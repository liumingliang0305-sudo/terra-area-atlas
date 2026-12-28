set -e
node_modules/.bin/esbuild app.js --bundle --minify --outfile=src/app.js
