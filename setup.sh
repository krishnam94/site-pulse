#!/bin/bash
# Source this file to set up your environment
# Usage: source setup.sh

# Load from .env file if it exists
if [ -f .env ]; then
    export $(grep -v '^#' .env | xargs)
    echo "Environment loaded from .env"
else
    echo "No .env file found. Create one with:"
    echo "  WLT_API_KEY=your_api_key_here"
    echo "  ANTHROPIC_API_KEY=your_api_key_here"
fi

echo ""
echo "Ready to run:"
echo "  cd gaussian-splat-character-controller && npm run dev   # Frontend"
echo "  vercel dev                                              # Full stack (Vercel)"
