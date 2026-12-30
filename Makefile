HUGO_BIN ?= hugo

.PHONY: serve check evidence build new-note new-project export-velog

serve:
	$(HUGO_BIN) server --buildDrafts --navigateToChanged

check:
	HUGO_BIN="$(HUGO_BIN)" ./scripts/check.sh

# Re-run the two pinned experiments from a full Git checkout. Keep shallow
# checkouts usable for normal builds, and never overwrite published evidence.
evidence:
	@set -eu; tmp=$$(mktemp); trap 'rm -f -- "$$tmp"' EXIT; \
	for name in restore release; do \
	  HUGO_BIN="$(HUGO_BIN)" python3 "scripts/$${name}_drill.py" > "$$tmp"; \
	  diff -u "static/evidence/$$name-3d8a1a0.json" "$$tmp"; \
	  echo "$$name matched the published evidence"; \
	done

build:
	$(HUGO_BIN) --environment production --panicOnWarning --minify

new-note:
	@test -n "$(SLUG)" || (echo 'Usage: make new-note SLUG=my-note' >&2; exit 2)
	HUGO_BIN="$(HUGO_BIN)" ./scripts/new-content.sh notes "$(SLUG)"

new-project:
	@test -n "$(SLUG)" || (echo 'Usage: make new-project SLUG=my-project' >&2; exit 2)
	HUGO_BIN="$(HUGO_BIN)" ./scripts/new-content.sh projects "$(SLUG)"

export-velog:
	@test -n "$(SOURCE)" || (echo 'Usage: make export-velog SOURCE=stories/post.md [OUTPUT=/tmp/post.md]' >&2; exit 2)
	python3 scripts/export-velog.py "$(SOURCE)" $(if $(OUTPUT),--output "$(OUTPUT)",)
