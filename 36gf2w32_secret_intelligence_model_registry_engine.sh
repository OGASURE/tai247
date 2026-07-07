#!/bin/bash
# =============================================================================
# 36gf2w32_secret_intelligence_model_registry_engine.sh
# Secret Intelligence Model Registry Engine (W32) Installer - PRODUCTION FINAL
# =============================================================================

set -e
set -o pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

ENGINE_NAME="secretIntelligenceModelRegistryEngine"
ENGINE_DIR="src/services/taiCore/${ENGINE_NAME}"
DOCS_DIR="docs/secret-intelligence/w32-model-registry"
TESTS_DIR="tests"
BACKUP_SUFFIX=".backup.$(date +%Y%m%d_%H%M%S)"

TOTAL_STEPS=35
CURRENT_STEP=0

ERROR_OCCURRED=0
ROLLBACK_NEEDED=0
BACKUP_FILES=()
BACKUP_DIRS=()

print_header() {
    echo -e "\n${BLUE}╔══════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${BLUE}║${NC}  ${GREEN}W32 Secret Intelligence Model Registry Engine Installer${NC}    ${BLUE}║${NC}"
    echo -e "${BLUE}╚══════════════════════════════════════════════════════════════════╝${NC}"
}

print_step() {
    CURRENT_STEP=$((CURRENT_STEP + 1))
    echo -e "\n${BLUE}[${CURRENT_STEP}/${TOTAL_STEPS}]${NC} ${YELLOW}$1${NC}"
}

print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

backup_file() {
    local file="$1"
    if [ -f "$file" ]; then
        local backup="${file}${BACKUP_SUFFIX}"
        cp "$file" "$backup"
        BACKUP_FILES+=("$backup")
        print_success "Backed up: $file"
    fi
}

backup_directory() {
    local dir="$1"
    if [ -d "$dir" ]; then
        local backup="${dir}${BACKUP_SUFFIX}"
        cp -r "$dir" "$backup"
        BACKUP_DIRS+=("$backup")
        print_success "Backed up directory: $dir"
    fi
}

rollback() {
    echo -e "\n${RED}ROLLBACK INITIATED${NC}"
    for backup in "${BACKUP_DIRS[@]}"; do
        local original="${backup%${BACKUP_SUFFIX}}"
        if [ -d "$backup" ]; then
            rm -rf "$original"
            mv "$backup" "$original"
        fi
    done
    for backup in "${BACKUP_FILES[@]}"; do
        local original="${backup%${BACKUP_SUFFIX}}"
        if [ -f "$backup" ]; then
            mv "$backup" "$original"
        fi
    done
    if [ -d "$ENGINE_DIR" ] && [ ! -d "${ENGINE_DIR}${BACKUP_SUFFIX}" ]; then
        rm -rf "$ENGINE_DIR"
    fi
    if [ -d "$DOCS_DIR" ] && [ ! -d "${DOCS_DIR}${BACKUP_SUFFIX}" ]; then
        rm -rf "$DOCS_DIR"
    fi
    if [ -f "${TESTS_DIR}/secret-intelligence-model-registry-engine.test.js" ]; then
        rm -f "${TESTS_DIR}/secret-intelligence-model-registry-engine.test.js"
    fi
    echo -e "\n${GREEN}Rollback completed${NC}"
    exit 1
}

trap 'if [ $? -ne 0 ]; then ERROR_OCCURRED=1; rollback; fi' ERR

print_header

print_step "Checking environment..."
if [ ! -d "src/services/taiCore" ]; then
    print_error "src/services/taiCore directory not found"
    exit 1
fi
print_success "Environment check passed"

print_step "Checking existing installation..."
if [ -d "$ENGINE_DIR" ]; then
    print_warning "Engine directory already exists"
    backup_directory "$ENGINE_DIR"
fi
print_success "Pre-installation checks passed"

print_step "Backing up existing files..."
backup_file "src/services/taiCore/index.js"
print_success "Backups completed"

print_step "Creating directories..."
mkdir -p "$ENGINE_DIR"
mkdir -p "$DOCS_DIR"
mkdir -p "data/registries/model/backups"
mkdir -p "data/registries/model/migrations"
mkdir -p "data/registries/model/audit"
mkdir -p "data/registries/model/encryption"
mkdir -p "data/registries/model/locks"
mkdir -p "data/registries/model/health"
print_success "Directories created"
