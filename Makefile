# Fretline build helpers.
#
# `make package` and `make dmg` run electron-builder, whose `afterPack` hook
# (scripts/after-pack.cjs) ad-hoc signs the .app automatically.
# `make install` copies the signed bundle to /Applications.

APP_NAME      ?= Fretline
HOST_ARCH     := $(shell uname -m)
ifeq ($(HOST_ARCH),arm64)
DIST_DIR      ?= dist/mac-arm64
else
DIST_DIR      ?= dist/mac
endif
DIST_APP      ?= $(DIST_DIR)/$(APP_NAME).app
INSTALLED_APP ?= /Applications/$(APP_NAME).app
LSREGISTER    := /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister

.PHONY: help dev build package dmg sign verify install open clean

help:
	@echo "Usage: make <target>"
	@echo ""
	@echo "  dev       Run the app in development mode"
	@echo "  build     Compile main/preload/renderer into out/"
	@echo "  package   Build a signed .app into dist/mac-<arch>/"
	@echo "  dmg       Build signed .dmg and .zip installers"
	@echo "  sign      Re-sign the packaged .app ad-hoc"
	@echo "  verify    Verify the packaged .app signature"
	@echo "  install   Build, sign and copy the app to /Applications"
	@echo "  open      Launch the installed app"
	@echo "  clean     Remove build output"

dev:
	pnpm dev

build:
	pnpm build

package:
	pnpm package

dmg:
	pnpm package:dmg

sign:
	@test -d "$(DIST_APP)" || (echo "missing $(DIST_APP) — run 'make package' first"; exit 1)
	node scripts/sign-app.cjs "$(DIST_APP)"
	codesign --verify --deep --strict --verbose=2 "$(DIST_APP)"

verify:
	@test -d "$(DIST_APP)" || (echo "missing $(DIST_APP) — run 'make package' first"; exit 1)
	codesign --verify --deep --strict --verbose=2 "$(DIST_APP)"

install: package
	@test -d "$(DIST_APP)" || (echo "missing $(DIST_APP)"; exit 1)
	-@pkill -f "$(INSTALLED_APP)/Contents/MacOS/$(APP_NAME)" 2>/dev/null || true
	rm -rf "$(INSTALLED_APP)"
	ditto "$(DIST_APP)" "$(INSTALLED_APP)"
	-@xattr -dr com.apple.quarantine "$(INSTALLED_APP)" 2>/dev/null || true
	"$(LSREGISTER)" -f "$(INSTALLED_APP)"
	codesign --verify --deep --strict "$(INSTALLED_APP)"
	@echo "Installed $(INSTALLED_APP)"

open:
	open "$(INSTALLED_APP)"

clean:
	rm -rf out dist
