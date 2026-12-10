#!/bin/bash

# Switch .env file based on environment
# Usage: ./scripts/switch-env.sh [production|staging|development]

ENV=${1:-development}

echo "📝 Switching to $ENV environment..."

if [ "$ENV" = "production" ]; then
  if [ -f "envs/production.env" ]; then
    cp envs/production.env .env
    echo "✅ Switched to envs/production.env (port 3001)"
  else
    echo "❌ envs/production.env not found!"
    exit 1
  fi
elif [ "$ENV" = "staging" ]; then
  if [ -f "envs/staging.env" ]; then
    cp envs/staging.env .env
    echo "✅ Switched to envs/staging.env (port 3000)"
  else
    echo "❌ envs/staging.env not found!"
    exit 1
  fi
elif [ "$ENV" = "development" ]; then
  if [ -f "envs/development.env" ]; then
    cp envs/development.env .env
    echo "✅ Switched to envs/development.env"
  else
    echo "❌ envs/development.env not found!"
    exit 1
  fi
else
  echo "❌ Invalid environment: $ENV"
  echo "Usage: $0 [production|staging|development]"
  exit 1
fi
