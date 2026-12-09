#!/bin/bash

# Auto-clear .next cache when switching branches
# Usage: Add to .git/hooks/post-checkout

echo "🧹 Clearing .next cache..."

if [ -d ".next" ]; then
  rm -rf .next
  echo "✅ Cache cleared"
else
  echo "ℹ️  No cache to clear"
fi
