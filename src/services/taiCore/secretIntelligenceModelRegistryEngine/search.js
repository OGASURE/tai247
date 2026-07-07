/**
 * Secret Intelligence Model Registry Engine - Search
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const model = require('./model');
const certification = require('./certification');
const {
    calculateModelScore,
    getModelCapabilities,
    deepClone,
    generateChecksum
} = require('./helpers');
const { SEARCH_CONFIG } = require('./constants');

let searchIndex = null;
let searchIndexChecksum = null;
let searchIndexTimestamp = null;
let searchCache = new Map();
const CACHE_TTL = SEARCH_CONFIG.cacheTTL || 60000;
const MAX_CACHE_SIZE = 1000;

async function buildSearchIndex() {
    const models = await storage.getModels();
    const index = {
        byId: {},
        byName: {},
        byProvider: {},
        byFamily: {},
        byTag: {},
        byCapability: {},
        byStatus: {},
        byRuntimeStatus: {},
        byCategory: {},
        byModality: {},
        byCostProfile: {},
        byCertification: {},
        byHealth: {},
        byVersion: {},
        byEndpoint: {},
        byMetadata: {},
        byDependency: {},
        byDate: {},
        byScore: {},
        allIds: [],
        terms: {},
        trigrams: {}
    };

    for (const modelData of models) {
        const id = modelData.id;
        index.allIds.push(id);
        index.byId[id] = deepClone(modelData);

        if (modelData.name) {
            const key = modelData.name.toLowerCase();
            if (!index.byName[key]) index.byName[key] = [];
            index.byName[key].push(id);
            indexTerms(index.terms, modelData.name, id);
            indexTrigrams(index.trigrams, modelData.name, id);
        }

        if (modelData.provider) {
            const key = modelData.provider.toLowerCase();
            if (!index.byProvider[key]) index.byProvider[key] = [];
            index.byProvider[key].push(id);
        }

        if (modelData.family) {
            const key = modelData.family.toLowerCase();
            if (!index.byFamily[key]) index.byFamily[key] = [];
            index.byFamily[key].push(id);
        }

        if (modelData.tags) {
            for (const tag of modelData.tags) {
                const key = tag.toLowerCase();
                if (!index.byTag[key]) index.byTag[key] = [];
                index.byTag[key].push(id);
            }
        }

        if (modelData.status) {
            const key = modelData.status.toLowerCase();
            if (!index.byStatus[key]) index.byStatus[key] = [];
            index.byStatus[key].push(id);
        }

        if (modelData.runtimeStatus) {
            const key = modelData.runtimeStatus.toLowerCase();
            if (!index.byRuntimeStatus[key]) index.byRuntimeStatus[key] = [];
            index.byRuntimeStatus[key].push(id);
        }

        if (modelData.category) {
            const key = modelData.category.toLowerCase();
            if (!index.byCategory[key]) index.byCategory[key] = [];
            index.byCategory[key].push(id);
        }

        if (modelData.modality) {
            const key = modelData.modality.toLowerCase();
            if (!index.byModality[key]) index.byModality[key] = [];
            index.byModality[key].push(id);
        }

        if (modelData.costProfile) {
            const key = modelData.costProfile.toLowerCase();
            if (!index.byCostProfile[key]) index.byCostProfile[key] = [];
            index.byCostProfile[key].push(id);
        }

        if (modelData.certified !== undefined) {
            const key = modelData.certified ? 'certified' : 'uncertified';
            if (!index.byCertification[key]) index.byCertification[key] = [];
            index.byCertification[key].push(id);
        }

        if (modelData.health !== undefined) {
            const bucket = Math.floor(modelData.health / 10) * 10;
            const key = `health_${bucket}`;
            if (!index.byHealth[key]) index.byHealth[key] = [];
            index.byHealth[key].push(id);
        }

        if (modelData.version) {
            const key = modelData.version;
            if (!index.byVersion[key]) index.byVersion[key] = [];
            index.byVersion[key].push(id);
        }

        if (modelData.endpoint) {
            const key = modelData.endpoint.toLowerCase();
            if (!index.byEndpoint[key]) index.byEndpoint[key] = [];
            index.byEndpoint[key].push(id);
        }

        if (modelData.metadata) {
            for (const [key, value] of Object.entries(modelData.metadata)) {
                const metaKey = `metadata_${key}_${String(value).toLowerCase()}`;
                if (!index.byMetadata[metaKey]) index.byMetadata[metaKey] = [];
                index.byMetadata[metaKey].push(id);
            }
        }

        if (modelData.dependencies) {
            for (const dep of modelData.dependencies) {
                const key = dep.toLowerCase();
                if (!index.byDependency[key]) index.byDependency[key] = [];
                index.byDependency[key].push(id);
            }
        }

        if (modelData.createdAt) {
            const date = new Date(modelData.createdAt);
            const key = date.toISOString().split('T')[0];
            if (!index.byDate[key]) index.byDate[key] = [];
            index.byDate[key].push(id);
        }

        const score = calculateModelScore(modelData);
        const scoreBucket = Math.floor(score / 10) * 10;
        const scoreKey = `score_${scoreBucket}`;
        if (!index.byScore[scoreKey]) index.byScore[scoreKey] = [];
        index.byScore[scoreKey].push(id);

        const capabilities = getModelCapabilities(modelData);
        for (const cap of capabilities) {
            const key = cap.toLowerCase();
            if (!index.byCapability[key]) index.byCapability[key] = [];
            index.byCapability[key].push(id);
        }
    }

    const termsForChecksum = {};
    for (const [key, value] of Object.entries(index.terms)) {
        termsForChecksum[key] = Array.from(value);
    }

    const trigramsForChecksum = {};
    for (const [key, value] of Object.entries(index.trigrams)) {
        trigramsForChecksum[key] = Array.from(value);
    }

    const indexForChecksum = {
        ...index,
        terms: termsForChecksum,
        trigrams: trigramsForChecksum
    };

    searchIndex = index;
    searchIndexChecksum = generateChecksum(JSON.stringify(indexForChecksum));
    searchIndexTimestamp = new Date().toISOString();

    cleanExpiredCache();

    return {
        totalModels: models.length,
        checksum: searchIndexChecksum,
        timestamp: searchIndexTimestamp,
        index: index
    };
}

function indexTerms(terms, text, id) {
    const words = text.toLowerCase().split(/\s+/);
    for (const word of words) {
        if (word.length < 2) continue;
        if (!terms[word]) terms[word] = new Set();
        terms[word].add(id);
    }
}

function indexTrigrams(trigrams, text, id) {
    const clean = text.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (let i = 0; i < clean.length - 2; i++) {
        const trigram = clean.substring(i, i + 3);
        if (!trigrams[trigram]) trigrams[trigram] = new Set();
        trigrams[trigram].add(id);
    }
}

function cleanExpiredCache() {
    const now = Date.now();
    for (const [key, value] of searchCache) {
        if ((now - value.timestamp) > CACHE_TTL) {
            searchCache.delete(key);
        }
    }
}

function trimCache() {
    if (searchCache.size > MAX_CACHE_SIZE) {
        const entries = Array.from(searchCache.entries());
        entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
        const toDelete = entries.slice(0, entries.length - MAX_CACHE_SIZE);
        for (const [key] of toDelete) {
            searchCache.delete(key);
        }
    }
}

async function rebuildSearchIndex() {
    searchIndex = null;
    searchIndexChecksum = null;
    searchIndexTimestamp = null;
    searchCache.clear();
    return await buildSearchIndex();
}

async function verifySearchIndex() {
    if (!searchIndex) {
        await buildSearchIndex();
    }

    const models = await storage.getModels();

    const tempIndex = {
        byId: {},
        byName: {},
        byProvider: {},
        byFamily: {},
        byTag: {},
        byCapability: {},
        byStatus: {},
        byRuntimeStatus: {},
        byCategory: {},
        byModality: {},
        byCostProfile: {},
        byCertification: {},
        byHealth: {},
        byVersion: {},
        byEndpoint: {},
        byMetadata: {},
        byDependency: {},
        byDate: {},
        byScore: {},
        allIds: [],
        terms: {},
        trigrams: {}
    };

    for (const modelData of models) {
        const id = modelData.id;
        tempIndex.allIds.push(id);
        tempIndex.byId[id] = deepClone(modelData);

        if (modelData.name) {
            const key = modelData.name.toLowerCase();
            if (!tempIndex.byName[key]) tempIndex.byName[key] = [];
            tempIndex.byName[key].push(id);
            indexTerms(tempIndex.terms, modelData.name, id);
            indexTrigrams(tempIndex.trigrams, modelData.name, id);
        }

        if (modelData.provider) {
            const key = modelData.provider.toLowerCase();
            if (!tempIndex.byProvider[key]) tempIndex.byProvider[key] = [];
            tempIndex.byProvider[key].push(id);
        }

        if (modelData.family) {
            const key = modelData.family.toLowerCase();
            if (!tempIndex.byFamily[key]) tempIndex.byFamily[key] = [];
            tempIndex.byFamily[key].push(id);
        }

        if (modelData.tags) {
            for (const tag of modelData.tags) {
                const key = tag.toLowerCase();
                if (!tempIndex.byTag[key]) tempIndex.byTag[key] = [];
                tempIndex.byTag[key].push(id);
            }
        }

        if (modelData.status) {
            const key = modelData.status.toLowerCase();
            if (!tempIndex.byStatus[key]) tempIndex.byStatus[key] = [];
            tempIndex.byStatus[key].push(id);
        }

        if (modelData.runtimeStatus) {
            const key = modelData.runtimeStatus.toLowerCase();
            if (!tempIndex.byRuntimeStatus[key]) tempIndex.byRuntimeStatus[key] = [];
            tempIndex.byRuntimeStatus[key].push(id);
        }

        if (modelData.category) {
            const key = modelData.category.toLowerCase();
            if (!tempIndex.byCategory[key]) tempIndex.byCategory[key] = [];
            tempIndex.byCategory[key].push(id);
        }

        if (modelData.modality) {
            const key = modelData.modality.toLowerCase();
            if (!tempIndex.byModality[key]) tempIndex.byModality[key] = [];
            tempIndex.byModality[key].push(id);
        }

        if (modelData.costProfile) {
            const key = modelData.costProfile.toLowerCase();
            if (!tempIndex.byCostProfile[key]) tempIndex.byCostProfile[key] = [];
            tempIndex.byCostProfile[key].push(id);
        }

        if (modelData.certified !== undefined) {
            const key = modelData.certified ? 'certified' : 'uncertified';
            if (!tempIndex.byCertification[key]) tempIndex.byCertification[key] = [];
            tempIndex.byCertification[key].push(id);
        }

        if (modelData.health !== undefined) {
            const bucket = Math.floor(modelData.health / 10) * 10;
            const key = `health_${bucket}`;
            if (!tempIndex.byHealth[key]) tempIndex.byHealth[key] = [];
            tempIndex.byHealth[key].push(id);
        }

        if (modelData.version) {
            const key = modelData.version;
            if (!tempIndex.byVersion[key]) tempIndex.byVersion[key] = [];
            tempIndex.byVersion[key].push(id);
        }

        if (modelData.endpoint) {
            const key = modelData.endpoint.toLowerCase();
            if (!tempIndex.byEndpoint[key]) tempIndex.byEndpoint[key] = [];
            tempIndex.byEndpoint[key].push(id);
        }

        if (modelData.metadata) {
            for (const [key, value] of Object.entries(modelData.metadata)) {
                const metaKey = `metadata_${key}_${String(value).toLowerCase()}`;
                if (!tempIndex.byMetadata[metaKey]) tempIndex.byMetadata[metaKey] = [];
                tempIndex.byMetadata[metaKey].push(id);
            }
        }

        if (modelData.dependencies) {
            for (const dep of modelData.dependencies) {
                const key = dep.toLowerCase();
                if (!tempIndex.byDependency[key]) tempIndex.byDependency[key] = [];
                tempIndex.byDependency[key].push(id);
            }
        }

        if (modelData.createdAt) {
            const date = new Date(modelData.createdAt);
            const key = date.toISOString().split('T')[0];
            if (!tempIndex.byDate[key]) tempIndex.byDate[key] = [];
            tempIndex.byDate[key].push(id);
        }

        const score = calculateModelScore(modelData);
        const scoreBucket = Math.floor(score / 10) * 10;
        const scoreKey = `score_${scoreBucket}`;
        if (!tempIndex.byScore[scoreKey]) tempIndex.byScore[scoreKey] = [];
        tempIndex.byScore[scoreKey].push(id);

        const capabilities = getModelCapabilities(modelData);
        for (const cap of capabilities) {
            const key = cap.toLowerCase();
            if (!tempIndex.byCapability[key]) tempIndex.byCapability[key] = [];
            tempIndex.byCapability[key].push(id);
        }
    }

    const termsForChecksum = {};
    for (const [key, value] of Object.entries(tempIndex.terms)) {
        termsForChecksum[key] = Array.from(value);
    }

    const trigramsForChecksum = {};
    for (const [key, value] of Object.entries(tempIndex.trigrams)) {
        trigramsForChecksum[key] = Array.from(value);
    }

    const tempIndexForChecksum = {
        ...tempIndex,
        terms: termsForChecksum,
        trigrams: trigramsForChecksum
    };

    const tempChecksum = generateChecksum(JSON.stringify(tempIndexForChecksum));
    const isValid = tempChecksum === searchIndexChecksum;

    return {
        valid: isValid,
        checksum: searchIndexChecksum,
        computed: tempChecksum,
        totalModels: models.length,
        indexedModels: searchIndex.allIds.length,
        timestamp: searchIndexTimestamp,
        allIdsMatch: JSON.stringify(searchIndex.allIds.sort()) === JSON.stringify(tempIndex.allIds.sort()),
        termCountMatch: Object.keys(searchIndex.terms).length === Object.keys(tempIndex.terms).length,
        trigramCountMatch: Object.keys(searchIndex.trigrams).length === Object.keys(tempIndex.trigrams).length,
        byNameMatch: Object.keys(searchIndex.byName).length === Object.keys(tempIndex.byName).length,
        byProviderMatch: Object.keys(searchIndex.byProvider).length === Object.keys(tempIndex.byProvider).length
    };
}

function clearSearchCache() {
    searchCache.clear();
    return { cleared: true, timestamp: new Date().toISOString() };
}

async function getSearchStatistics() {
    if (!searchIndex) {
        await buildSearchIndex();
    }

    const models = await storage.getModels();
    const indexForStats = searchIndex;

    let termCount = 0;
    for (const [key, value] of Object.entries(indexForStats.terms)) {
        if (value instanceof Set) {
            termCount += value.size;
        } else {
            termCount += (value || []).length;
        }
    }

    let trigramCount = 0;
    for (const [key, value] of Object.entries(indexForStats.trigrams)) {
        if (value instanceof Set) {
            trigramCount += value.size;
        } else {
            trigramCount += (value || []).length;
        }
    }

    const termsForSize = {};
    for (const [key, value] of Object.entries(indexForStats.terms)) {
        termsForSize[key] = Array.from(value);
    }
    const trigramsForSize = {};
    for (const [key, value] of Object.entries(indexForStats.trigrams)) {
        trigramsForSize[key] = Array.from(value);
    }
    const normalizedIndex = {
        ...indexForStats,
        terms: termsForSize,
        trigrams: trigramsForSize
    };

    return {
        timestamp: new Date().toISOString(),
        totalModels: models.length,
        indexedModels: searchIndex.allIds.length,
        uniqueTerms: Object.keys(searchIndex.terms).length,
        uniqueTrigrams: Object.keys(searchIndex.trigrams).length,
        termEntries: termCount,
        trigramEntries: trigramCount,
        indexSize: JSON.stringify(normalizedIndex).length,
        checksum: searchIndexChecksum,
        cacheSize: searchCache.size,
        indexBuiltAt: searchIndexTimestamp
    };
}

function calculateSearchScore(modelData, query) {
    let score = 0;
    const terms = query.split(/\s+/);

    for (const term of terms) {
        if (modelData.name && modelData.name.toLowerCase().includes(term)) {
            score += 10;
        }

        if (modelData.description && modelData.description.toLowerCase().includes(term)) {
            score += 5;
        }

        if (modelData.provider && modelData.provider.toLowerCase().includes(term)) {
            score += 8;
        }

        if (modelData.family && modelData.family.toLowerCase().includes(term)) {
            score += 8;
        }

        if (modelData.tags && modelData.tags.some(t => t.toLowerCase().includes(term))) {
            score += 6;
        }

        const capabilities = getModelCapabilities(modelData);
        if (capabilities.some(c => c.toLowerCase().includes(term))) {
            score += 4;
        }

        if (modelData.name && modelData.name.toLowerCase() === term) {
            score += 20;
        }

        if (modelData.provider && modelData.provider.toLowerCase() === term) {
            score += 15;
        }

        if (modelData.family && modelData.family.toLowerCase() === term) {
            score += 10;
        }
    }

    if (modelData.certified) {
        score += 5;
    }

    if (modelData.health && modelData.health >= 70) {
        score += 3;
    }

    if (modelData.runtimeStatus === 'online') {
        score += 5;
    }

    return score;
}

function calculateFuzzyScore(modelData, query) {
    let score = 0;
    const terms = query.split(/\s+/);

    for (const term of terms) {
        const nameMatch = modelData.name && modelData.name.toLowerCase().includes(term);
        const descMatch = modelData.description && modelData.description.toLowerCase().includes(term);
        const providerMatch = modelData.provider && modelData.provider.toLowerCase().includes(term);
        const familyMatch = modelData.family && modelData.family.toLowerCase().includes(term);
        const tagMatch = modelData.tags && modelData.tags.some(t => t.toLowerCase().includes(term));

        if (nameMatch) {
            const idx = modelData.name.toLowerCase().indexOf(term);
            const proximity = 1 - (idx / modelData.name.length);
            score += 10 * proximity;
        }

        if (descMatch) {
            const idx = modelData.description.toLowerCase().indexOf(term);
            const proximity = 1 - (idx / modelData.description.length);
            score += 5 * proximity;
        }

        if (providerMatch) {
            score += 8;
        }

        if (familyMatch) {
            score += 8;
        }

        if (tagMatch) {
            score += 6;
        }

        const capabilities = getModelCapabilities(modelData);
        const capMatch = capabilities.some(c => c.toLowerCase().includes(term));
        if (capMatch) {
            score += 4;
        }

        const exactName = modelData.name && modelData.name.toLowerCase() === term;
        const exactProvider = modelData.provider && modelData.provider.toLowerCase() === term;
        const exactFamily = modelData.family && modelData.family.toLowerCase() === term;

        if (exactName) {
            score += 20;
        }

        if (exactProvider) {
            score += 15;
        }

        if (exactFamily) {
            score += 10;
        }
    }

    if (modelData.certified) {
        score += 5;
    }

    if (modelData.health && modelData.health >= 70) {
        score += 3;
    }

    if (modelData.runtimeStatus === 'online') {
        score += 5;
    }

    return Math.min(100, score);
}

function paginateResults(results, page = 1, limit = 20) {
    const total = results.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const end = Math.min(start + limit, total);
    const items = results.slice(start, end);

    return {
        items,
        total,
        page,
        limit,
        totalPages,
        hasNext: page < totalPages,
        hasPrevious: page > 1
    };
}

function sortResults(results, sortBy = 'score', order = 'desc') {
    const sorted = [...results];
    sorted.sort((a, b) => {
        let aVal = a[sortBy];
        let bVal = b[sortBy];

        if (sortBy === 'score') {
            aVal = a.searchScore || calculateModelScore(a);
            bVal = b.searchScore || calculateModelScore(b);
        }

        if (typeof aVal === 'string') {
            return order === 'desc' ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
        }

        return order === 'desc' ? bVal - aVal : aVal - bVal;
    });

    return sorted;
}

function groupResults(results, groupBy) {
    const grouped = {};
    for (const item of results) {
        const key = item[groupBy] || 'unknown';
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(item);
    }
    return grouped;
}

function removeDuplicates(results) {
    const seen = new Set();
    return results.filter(item => {
        const key = item.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function highlightMatches(text, query) {
    if (!text || !query) return text;

    const searchTerm = query.toLowerCase();
    const regex = new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    return text.replace(regex, '<mark>$1</mark>');
}

function applyFiltersAndPagination(results, options = {}) {
    let filtered = results;

    if (options.sortBy) {
        filtered = sortResults(filtered, options.sortBy, options.order);
    } else {
        filtered = sortResults(filtered, 'score', 'desc');
    }

    if (options.limit) {
        return paginateResults(filtered, options.page || 1, options.limit);
    }

    return filtered;
}

async function search(query, options = {}) {
    if (!query || typeof query !== 'string') {
        return [];
    }
    return await searchModels(query, options);
}

async function searchModels(query, options = {}) {
    if (!query || typeof query !== 'string') {
        return [];
    }

    if (!searchIndex) {
        await buildSearchIndex();
    }

    cleanExpiredCache();
    trimCache();

    const cacheKey = `search:${query}:${JSON.stringify(options)}`;
    const cached = searchCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
        return cached.results;
    }

    const searchTerm = query.toLowerCase().trim();
    const terms = searchTerm.split(/\s+/);
    const results = new Set();
    const scores = new Map();

    for (const term of terms) {
        const exactMatches = searchIndex.byName[term] || [];
        const termMatches = Object.keys(searchIndex.terms)
            .filter(t => t.includes(term))
            .flatMap(t => {
                const value = searchIndex.terms[t];
                return value instanceof Set ? Array.from(value) : (value || []);
            });

        const trigramMatches = (() => {
            if (searchIndex.trigrams[term]) {
                const value = searchIndex.trigrams[term];
                return value instanceof Set ? Array.from(value) : (value || []);
            }
            return [];
        })();

        const allMatches = [...exactMatches, ...termMatches, ...trigramMatches];

        for (const id of allMatches) {
            const modelData = searchIndex.byId[id];
            if (!modelData) continue;

            const score = calculateSearchScore(modelData, searchTerm);
            if (!scores.has(id) || scores.get(id) < score) {
                scores.set(id, score);
            }
            results.add(id);
        }
    }

    const finalResults = Array.from(results)
        .filter(id => {
            const score = scores.get(id) || 0;
            return score > (options.minScore || SEARCH_CONFIG.minScore);
        })
        .map(id => ({
            ...searchIndex.byId[id],
            searchScore: scores.get(id) || 0,
            capabilities: getModelCapabilities(searchIndex.byId[id])
        }))
        .sort((a, b) => b.searchScore - a.searchScore);

    const paginated = paginateResults(finalResults, options.page || 1, options.limit || SEARCH_CONFIG.defaultLimit);
    const result = paginated.items.map(m => deepClone(m));

    searchCache.set(cacheKey, { results: result, timestamp: Date.now() });

    return result;
}

async function searchByName(name, options = {}) {
    if (!name || typeof name !== 'string') {
        return [];
    }

    if (!searchIndex) {
        await buildSearchIndex();
    }

    const searchTerm = name.toLowerCase().trim();
    const ids = searchIndex.byName[searchTerm] || [];
    const results = ids
        .map(id => searchIndex.byId[id])
        .filter(Boolean)
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function searchByProvider(provider, options = {}) {
    return await model.findByProvider(provider, options);
}

async function searchByFamily(family, options = {}) {
    return await model.findByFamily(family, options);
}

async function searchByCategory(category, options = {}) {
    return await model.findByCategory(category, options);
}

async function searchByCapability(capability, options = {}) {
    return await model.findByCapability(capability, options);
}

async function searchByTag(tag, options = {}) {
    return await model.findByTag(tag, options);
}

async function searchByRuntimeStatus(status, options = {}) {
    return await model.findByRuntimeStatus(status, options);
}

async function searchByAvailability(availability, options = {}) {
    return await model.findByAvailability(availability, options);
}

async function searchCertified(options = {}) {
    return await model.findCertifiedModels(options);
}

async function searchPending(options = {}) {
    return await certification.getPendingCertification(options);
}

async function searchSuspended(options = {}) {
    return await certification.getSuspendedCertifications(options);
}

async function searchExpired(options = {}) {
    return await certification.getExpiredCertifications(options);
}

async function searchDeprecated(options = {}) {
    return await model.listModels({ ...options, status: 'deprecated' });
}

async function searchByCost(costProfiles, options = {}) {
    const costs = Array.isArray(costProfiles) ? costProfiles : [costProfiles];
    return await model.listModels({ ...options, costProfile: costs });
}

async function searchByScore(minScore, maxScore, options = {}) {
    if (!searchIndex) {
        await buildSearchIndex();
    }

    let ids = [];
    const minBucket = Math.floor((minScore || 0) / 10) * 10;
    const maxBucket = Math.floor((maxScore || 100) / 10) * 10;

    for (let i = minBucket; i <= maxBucket; i += 10) {
        const key = `score_${i}`;
        const bucketIds = searchIndex.byScore[key] || [];
        ids = [...ids, ...bucketIds];
    }

    const uniqueIds = new Set(ids);
    const results = Array.from(uniqueIds)
        .map(id => searchIndex.byId[id])
        .filter(Boolean)
        .filter(m => {
            const score = calculateModelScore(m);
            return (minScore === undefined || score >= minScore) &&
                   (maxScore === undefined || score <= maxScore);
        })
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function searchByHealth(minHealth, maxHealth, options = {}) {
    return await model.listModels({
        ...options,
        minHealth: minHealth,
        maxHealth: maxHealth
    });
}

async function searchByContextWindow(minWindow, maxWindow, options = {}) {
    const models = await storage.getModels();
    const results = models
        .filter(m => {
            const window = m.contextWindow || 0;
            return (minWindow === undefined || window >= minWindow) &&
                   (maxWindow === undefined || window <= maxWindow);
        })
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function searchByLatency(maxLatency, options = {}) {
    const models = await storage.getModels();
    const results = models
        .filter(m => {
            const latency = m.latencyMs || 0;
            return latency <= maxLatency;
        })
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function searchByVersion(version, options = {}) {
    if (!searchIndex) {
        await buildSearchIndex();
    }

    const ids = searchIndex.byVersion[version] || [];
    const results = ids
        .map(id => searchIndex.byId[id])
        .filter(Boolean)
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function searchByEndpoint(endpoint, options = {}) {
    if (!searchIndex) {
        await buildSearchIndex();
    }

    const searchKey = endpoint.toLowerCase();
    const ids = searchIndex.byEndpoint[searchKey] || [];

    const results = ids
        .map(id => searchIndex.byId[id])
        .filter(Boolean)
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function searchByDate(fromDate, toDate, options = {}) {
    if (!searchIndex) {
        await buildSearchIndex();
    }

    const from = fromDate ? new Date(fromDate) : null;
    const to = toDate ? new Date(toDate) : null;

    let ids = [];
    for (const [dateStr, dateIds] of Object.entries(searchIndex.byDate)) {
        const date = new Date(dateStr);
        if ((!from || date >= from) && (!to || date <= to)) {
            ids = [...ids, ...dateIds];
        }
    }

    const uniqueIds = new Set(ids);
    const results = Array.from(uniqueIds)
        .map(id => searchIndex.byId[id])
        .filter(Boolean)
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function searchByCustomFilter(filterFn, options = {}) {
    if (typeof filterFn !== 'function') {
        throw new Error('Filter must be a function');
    }

    const models = await storage.getModels();
    const results = models
        .filter(filterFn)
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function advancedSearch(filters = {}) {
    let models = await storage.getModels();

    if (filters.query) {
        const results = await searchModels(filters.query, { limit: 1000 });
        models = results.map(r => ({ ...r, searchScore: r.searchScore }));
    }

    if (filters.provider) {
        const providers = Array.isArray(filters.provider) ? filters.provider : [filters.provider];
        models = models.filter(m => providers.includes(m.provider));
    }

    if (filters.family) {
        const families = Array.isArray(filters.family) ? filters.family : [filters.family];
        models = models.filter(m => families.includes(m.family));
    }

    if (filters.status) {
        const statuses = Array.isArray(filters.status) ? filters.status : [filters.status];
        models = models.filter(m => statuses.includes(m.status));
    }

    if (filters.runtimeStatus) {
        const statuses = Array.isArray(filters.runtimeStatus) ? filters.runtimeStatus : [filters.runtimeStatus];
        models = models.filter(m => statuses.includes(m.runtimeStatus));
    }

    if (filters.category) {
        const categories = Array.isArray(filters.category) ? filters.category : [filters.category];
        models = models.filter(m => categories.includes(m.category));
    }

    if (filters.modality) {
        const modalities = Array.isArray(filters.modality) ? filters.modality : [filters.modality];
        models = models.filter(m => modalities.includes(m.modality));
    }

    if (filters.certified !== undefined) {
        models = models.filter(m => m.certified === filters.certified);
    }

    if (filters.availability) {
        const availabilities = Array.isArray(filters.availability) ? filters.availability : [filters.availability];
        models = models.filter(m => availabilities.includes(m.availability));
    }

    if (filters.costProfile) {
        const costs = Array.isArray(filters.costProfile) ? filters.costProfile : [filters.costProfile];
        models = models.filter(m => costs.includes(m.costProfile));
    }

    if (filters.minHealth) {
        models = models.filter(m => m.health >= filters.minHealth);
    }

    if (filters.capability) {
        const capabilities = Array.isArray(filters.capability) ? filters.capability : [filters.capability];
        models = models.filter(m => {
            const caps = getModelCapabilities(m);
            return capabilities.every(c => caps.includes(c));
        });
    }

    if (filters.tags) {
        const tags = Array.isArray(filters.tags) ? filters.tags : [filters.tags];
        models = models.filter(m => m.tags && tags.every(t => m.tags.includes(t)));
    }

    if (filters.sortBy) {
        models.sort((a, b) => {
            const aVal = a[filters.sortBy];
            const bVal = b[filters.sortBy];
            if (typeof aVal === 'string') {
                return filters.order === 'desc' ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
            }
            return filters.order === 'desc' ? bVal - aVal : aVal - bVal;
        });
    } else {
        models.sort((a, b) => {
            const scoreA = a.searchScore || calculateModelScore(a);
            const scoreB = b.searchScore || calculateModelScore(b);
            return scoreB - scoreA;
        });
    }

    if (filters.limit) {
        models = models.slice(0, filters.limit);
    }

    return models.map(m => deepClone(m));
}

async function fuzzySearch(query, options = {}) {
    if (!query || typeof query !== 'string') {
        return [];
    }

    const models = await storage.getModels();
    const searchTerm = query.toLowerCase().trim();
    const results = [];

    for (const modelData of models) {
        const score = calculateFuzzyScore(modelData, searchTerm);
        if (score > (options.minScore || 0.3)) {
            results.push({
                ...modelData,
                searchScore: score,
                capabilities: getModelCapabilities(modelData)
            });
        }
    }

    results.sort((a, b) => b.searchScore - a.searchScore);

    const limit = options.limit || 20;
    return results.slice(0, limit).map(m => deepClone(m));
}

async function exactSearch(query, options = {}) {
    if (!query || typeof query !== 'string') {
        return [];
    }

    const models = await storage.getModels();
    const searchTerm = query.toLowerCase().trim();

    const results = models
        .filter(m => {
            const nameMatch = m.name && m.name.toLowerCase() === searchTerm;
            const providerMatch = m.provider && m.provider.toLowerCase() === searchTerm;
            const familyMatch = m.family && m.family.toLowerCase() === searchTerm;
            return nameMatch || providerMatch || familyMatch;
        })
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function prefixSearch(query, options = {}) {
    if (!query || typeof query !== 'string') {
        return [];
    }

    if (!searchIndex) {
        await buildSearchIndex();
    }

    const searchTerm = query.toLowerCase().trim();
    const matchedTerms = Object.keys(searchIndex.terms)
        .filter(t => t.startsWith(searchTerm));

    const ids = new Set();
    for (const term of matchedTerms) {
        const value = searchIndex.terms[term];
        const termIds = value instanceof Set ? Array.from(value) : (value || []);
        for (const id of termIds) {
            ids.add(id);
        }
    }

    const results = Array.from(ids)
        .map(id => searchIndex.byId[id])
        .filter(Boolean)
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function regexSearch(pattern, options = {}) {
    if (!pattern) {
        return [];
    }

    const regex = new RegExp(pattern, 'i');
    const models = await storage.getModels();

    const results = models
        .filter(m => {
            const nameMatch = m.name && regex.test(m.name);
            const descMatch = m.description && regex.test(m.description);
            const providerMatch = m.provider && regex.test(m.provider);
            const familyMatch = m.family && regex.test(m.family);
            return nameMatch || descMatch || providerMatch || familyMatch;
        })
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function searchMetadata(key, value, options = {}) {
    if (!key) {
        return [];
    }

    if (!searchIndex) {
        await buildSearchIndex();
    }

    const searchKey = `metadata_${key}_${String(value).toLowerCase()}`;
    const ids = searchIndex.byMetadata[searchKey] || [];

    const results = ids
        .map(id => searchIndex.byId[id])
        .filter(Boolean)
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function searchDependencies(dependency, options = {}) {
    if (!dependency) {
        return [];
    }

    if (!searchIndex) {
        await buildSearchIndex();
    }

    const searchKey = dependency.toLowerCase();
    const ids = searchIndex.byDependency[searchKey] || [];

    const results = ids
        .map(id => searchIndex.byId[id])
        .filter(Boolean)
        .map(m => ({
            ...m,
            capabilities: getModelCapabilities(m)
        }));

    return applyFiltersAndPagination(results, options);
}

async function getSearchSuggestions(query, options = {}) {
    return await searchSuggestions(query, options);
}

async function searchSuggestions(query, options = {}) {
    if (!query || query.length < 2) {
        return [];
    }

    const models = await storage.getModels();
    const suggestions = new Map();
    const term = query.toLowerCase().trim();

    for (const modelData of models) {
        if (modelData.provider && modelData.provider.toLowerCase().includes(term)) {
            suggestions.set(`provider:${modelData.provider}`, {
                type: 'provider',
                value: modelData.provider,
                count: 1
            });
        }

        if (modelData.family && modelData.family.toLowerCase().includes(term)) {
            suggestions.set(`family:${modelData.family}`, {
                type: 'family',
                value: modelData.family,
                count: 1
            });
        }

        if (modelData.tags) {
            for (const tag of modelData.tags) {
                if (tag.toLowerCase().includes(term)) {
                    const key = `tag:${tag}`;
                    if (!suggestions.has(key)) {
                        suggestions.set(key, {
                            type: 'tag',
                            value: tag,
                            count: 0
                        });
                    }
                    suggestions.get(key).count++;
                }
            }
        }

        const capabilities = getModelCapabilities(modelData);
        for (const cap of capabilities) {
            if (cap.toLowerCase().includes(term)) {
                const key = `capability:${cap}`;
                if (!suggestions.has(key)) {
                    suggestions.set(key, {
                        type: 'capability',
                        value: cap,
                        count: 0
                    });
                }
                suggestions.get(key).count++;
            }
        }
    }

    const results = Array.from(suggestions.values());
    results.sort((a, b) => b.count - a.count);

    const limit = options.limit || 10;
    return results.slice(0, limit);
}

async function autocomplete(query, options = {}) {
    if (!query || typeof query !== 'string' || query.length < 2) {
        return [];
    }

    if (!searchIndex) {
        await buildSearchIndex();
    }

    const searchTerm = query.toLowerCase().trim();
    const suggestions = new Map();

    const matchedTerms = Object.keys(searchIndex.terms)
        .filter(t => t.startsWith(searchTerm))
        .slice(0, 50);

    for (const term of matchedTerms) {
        const value = searchIndex.terms[term];
        const ids = value instanceof Set ? Array.from(value) : (value || []);
        for (const id of ids) {
            const modelData = searchIndex.byId[id];
            if (modelData) {
                if (!suggestions.has(id)) {
                    suggestions.set(id, {
                        id: modelData.id,
                        name: modelData.name,
                        provider: modelData.provider,
                        family: modelData.family,
                        score: 0
                    });
                }
                const entry = suggestions.get(id);
                entry.score += 10 + (term === searchTerm ? 20 : 0);
            }
        }
    }

    const results = Array.from(suggestions.values())
        .sort((a, b) => b.score - a.score)
        .slice(0, options.limit || 10);

    return results;
}

module.exports = {
    search,
    searchModels,
    searchByName,
    searchByProvider,
    searchByFamily,
    searchByCategory,
    searchByCapability,
    searchByTag,
    searchByRuntimeStatus,
    searchByAvailability,
    searchCertified,
    searchPending,
    searchSuspended,
    searchExpired,
    searchDeprecated,
    advancedSearch,
    fuzzySearch,
    exactSearch,
    prefixSearch,
    regexSearch,
    searchMetadata,
    searchDependencies,
    searchByScore,
    searchByHealth,
    searchByContextWindow,
    searchByLatency,
    searchByCost,
    searchByVersion,
    searchByEndpoint,
    searchByDate,
    searchByCustomFilter,
    searchSuggestions,
    getSearchSuggestions,
    autocomplete,
    highlightMatches,
    paginateResults,
    sortResults,
    groupResults,
    removeDuplicates,
    buildSearchIndex,
    rebuildSearchIndex,
    verifySearchIndex,
    clearSearchCache,
    getSearchStatistics
};