#!/bin/bash

# Switch .env file based on environment
# Usage: ./scripts/switch-env.sh [production|staging|development]

ENV=${1:-development}

echo "📝 Switching to $ENV environment..."

if [ "$ENV" = "production" ]; then
  if [ -f ".env.production" ]; then
    cp .env.production .env
    echo "✅ Switched to .env.production"
  else
    echo "❌ .env.production not found!"
    exit 1
  fi
elif [ "$ENV" = "staging" ]; then
  if [ -f ".env.staging" ]; then
    cp .env.staging .env
    echo "✅ Switched to .env.staging"
  else
    echo "❌ .env.staging not found!"
    exit 1
  fi
elif [ "$ENV" = "development" ]; then
  if [ -f ".env.example" ]; then
    cp .env.example .env
    echo "✅ Switched to .env.example (development)"
  else
    echo "❌ .env.example not found!"
    exit 1
  fi
else
  echo "❌ Invalid environment: $ENV"
  echo "Usage: $0 [production|staging|development]"
  exit 1
fi
