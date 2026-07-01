#!/usr/bin/env bash
set -euo pipefail

echo "📚 07_docs"

mkdir -p docs

cat > docs/QR_PLATFORM.md <<'EOF'
# TAI QR Platform v1

Version: 1.0.0

Status: Production Candidate

---

# Purpose

TAI QR is a reusable commercial QR Platform.

It is not merely a QR code generator.

Every future TAI engine and every third-party developer should consume the QR Platform instead of interacting directly with the QR Engine.

The QR Engine is private.

The QR Platform is public.

---

# Vision

One QR Platform powering:

- WhatsApp
- Web
- Telegram
- Mobile Apps
- Browser Extensions
- Business Cards
- CVs
- Receipts
- Invoices
- Quotations
- Inventory
- Product Labels
- Packaging
- Event Tickets
- Marketing Campaigns
- Affiliate Links
- Future APIs

---

# Architecture

Applications

    WhatsApp
    Web
    Telegram
    Mobile App
    Browser Extension
    Third-party Developers

            │

            ▼

    QR Product Router

            │

            ▼

       QR Wizard

            │

            ▼

         QR SDK

            │

            ▼

        QR Engine

            │

            ▼

       QR Registry

            │

            ▼

         Database

---

# Folder Structure

src/services/qrPlatform/

    manifest.js

    platformSettings.js

    constants.js

    qrAssets.js

    qrSdk.js

    qrMenu.js

    qrWizard.js

    qrProductRouter.js

    auth/

        authenticateApi.js

---

# SDK

Applications must use:

QR.create()

QR.get()

QR.list()

QR.update()

QR.pause()

QR.activate()

QR.delete()

QR.stats()

QR.download()

QR.createStaticPreview()

Never import:

qrRegistry.js

or

qrGenerator.js

directly.

---

# REST API

Base URL

/api/v1/qr

Platform

GET /platform

GET /health

GET /version

GET /plans

GET /types

GET /sources

Operations

POST /create

POST /preview

GET /list

GET /:code

PATCH /:code

DELETE /:code

GET /:code/download

GET /:code/stats

POST /:code/pause

POST /:code/activate

---

# QR Metadata

Current metadata

Destination

Source

Campaign

Tracking

Alerts

Branding

Access Control

Future metadata

Affiliate

Tags

Labels

Departments

Regions

Product Category

Organization

Owner

Custom Fields

---

# Tracking

Current

Scan Count

Future

Country

State

City

GPS (optional)

Scan Timeline

Browser

Device

OS

Language

Referral

Campaign Attribution

Conversion Tracking

---

# Alert Engine

Current

WhatsApp Alerts (stub)

Future

Email

SMS

Telegram

Webhook

Slack

Discord

Microsoft Teams

---

# Access Control

Current

Public

Future

Password

PIN

Organization

Role Based

Membership

Subscription

One-time Access

Expiry Window

---

# Branding

Current

Branded

Plain

Future

Logo

Center Image

Gradient

Frame

Brand Themes

Corporate Templates

---

# Plans

Free

Dynamic QR

Limited active QR

Tracking

Pro

Permanent QR

Brand Removal

Advanced Analytics

Business

Higher Limits

API Access

Enterprise

Organizations

API Keys

Audit Logs

Webhooks

White Label

---

# Admin Dashboard

Future configurable variables

Platform Name

Pricing

Plans

Branding

API Keys

Rate Limits

Supported Types

Supported Sources

Languages

Analytics Retention

Alert Policies

Feature Flags

Affiliate Rules

Campaign Rules

---

# Development Rules

The QR Engine is private.

Every application must consume the QR SDK or the REST API.

Never bypass the SDK.

Never call the database directly from another product.

---

# Consumers

Identity Engine

Business Cards

CV Engine

Ledger

Receipt Engine

Invoice Engine

Marketing Engine

Customer Success Hub

Future third-party developers

All consumers must use the QR Platform.

EOF

echo "Documentation created."

echo
echo "Checking documentation..."

test -f docs/QR_PLATFORM.md

echo
echo "✅ Module 07 passed."
