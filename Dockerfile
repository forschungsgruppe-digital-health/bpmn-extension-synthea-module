# Modeler demo (bpmn.io + synthea extension) and the converter, in one image.
# xmllint (libxml2-utils) is included so `npm run validate` also works inside.
# A Java runtime and curl are included so tools/generate-testdata.sh can run Synthea.
FROM node:24-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends libxml2-utils openjdk-17-jre-headless curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# UTF-8 locale: Synthea writes patient files with accented names (María, Hernán); in the POSIX locale Java cannot create them.
ENV LANG=C.UTF-8 LC_ALL=C.UTF-8

WORKDIR /app

# Install first (own layer, cached until a package.json or the lockfile changes): exactly the versions
# in package-lock.json, the ones the checks ran with.
COPY package.json package-lock.json .npmrc ./
COPY demo/package.json demo/
COPY extension/lint/bpmnlint-plugin-synthea/package.json extension/lint/bpmnlint-plugin-synthea/
RUN npm ci --no-audit --no-fund

COPY . .

EXPOSE 5173
# --host so the port is reachable from outside the container.
CMD ["npm", "--prefix", "demo", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
