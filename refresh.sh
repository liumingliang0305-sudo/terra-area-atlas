#!/bin/bash
set -euo pipefail
mkdir -p raw geo src
for layer in admin_0_countries admin_1_states_provinces admin_0_boundary_lines_disputed_areas; do
 curl -fsSL --retry 2 "https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_${layer}.zip" -o "raw/${layer}.zip"
 unzip -oq "raw/${layer}.zip" -d raw
done
curl -fsSL 'https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json' -o raw/cn.json
curl -fsSL 'https://api.worldbank.org/v2/country/all/indicator/AG.SRF.TOTL.K2?format=json&per_page=20000&date=2000:2026' -o raw/area.json
curl -fsSL 'https://unstats.un.org/UNSDWebsite/publications/pocketbook/world-stats-pocketbook-2025.pdf' -o raw/un.pdf
curl -fsSL 'https://zh.wikipedia.org/wiki/中华人民共和国省级行政区面积列表' -o raw/prov.html
curl -fsSL 'https://zh.wikipedia.org/wiki/中华人民共和国地级行政区列表' -o raw/cities.html
curl -fsSL 'https://www.census.gov/geographies/reference-files/2010/geo/state-area.html' -o raw/us.html
python3 fetch.py
python3 un.py
python3 prepare.py
python3 border.py
python3 supplement.py
python3 cities.py
node topo.mjs
node validate.mjs
