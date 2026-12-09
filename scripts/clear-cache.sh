#!/bin/bash

# Clear .next cache
echo "🧹 Clearing .next cache..."
rm -rf .next
echo "✅ Cache cleared!"
echo ""
echo "Now run your environment:"
echo "  pnpm run dev:staging     # for staging"
echo "  pnpm run dev:production  # for production"
