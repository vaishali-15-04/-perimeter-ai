#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 2 ]; then
  echo "Usage: $0 <aws-region> <ecr-repo-uri>"
  echo "Example: $0 us-east-1 123456789012.dkr.ecr.us-east-1.amazonaws.com/perimeter-ai"
  exit 1
fi

AWS_REGION="$1"
REPO_URI="$2"
REGISTRY="${REPO_URI%%/*}"

echo "Logging in to ECR registry: ${REGISTRY}"
aws ecr get-login-password --region "${AWS_REGION}" | \
  docker login --username AWS --password-stdin "${REGISTRY}"

echo "Building image..."
docker build -t perimeter-ai:latest .

echo "Tagging image..."
docker tag perimeter-ai:latest "${REPO_URI}:latest"

echo "Pushing image..."
docker push "${REPO_URI}:latest"

echo "Success: pushed ${REPO_URI}:latest"
