#!/bin/sh
set -e

echo "=== Building WebShell Docker Image ==="

# Generate a random SERVER_SECRET if not set
if [ -z "$SERVER_SECRET" ]; then
  SERVER_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  echo "Generated SERVER_SECRET: $SERVER_SECRET"
fi

# Build and start
SERVER_SECRET="$SERVER_SECRET" docker compose up -d --build

echo ""
echo "WebShell is running at http://localhost:5003"
echo "To stop: docker compose down"
echo "To view logs: docker compose logs -f"
