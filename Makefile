# Fretline build helpers for the Tauri 2 Rust shell.

APP_NAME      ?= Fretline
HOST_ARCH     := $(shell uname -m)
ifeq ($(HOST_ARCH),arm64)
  BUNDLE_DIR  ?= src-tauri/target/release/bundle/macos
  DEBUG_DIR   ?= src-tauri/target/debug/bundle/macos
else
  BUNDLE_DIR  ?= src-tauri/target/release/bundle/macos
  DEBUG_DIR   ?= src-tauri/target/debug/bundle/macos
endif
DIST_APP      ?= $(BUNDLE_DIR)/$(APP_NAME).app
DEBUG_APP     ?= $(DEBUG_DIR)/$(APP_NAME).app
INSTALLED_APP ?= /Applications/$(APP_NAME).app
LSREGISTER    := /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister

.PHONY: help dev build package dmg linux win install open debug clean lint format check

help:
	@echo "Usage: make <target>"
	@echo ""
	@echo "  dev          Run the Tauri app in development mode"
	@echo "  build        Compile the Tauri app and installers"
	@echo "  package      Build a macOS .app into src-tauri/target/release/bundle/macos"
	@echo "  dmg          Build macOS .dmg"
	@echo "  linux        Build Linux AppImage and .deb on Linux"
	@echo "  win          Build the Windows NSIS installer on Windows"
	@echo "  debug        Build an unsigned debug .app for local smoke tests"
	@echo "  install      Build and copy the macOS app to /Applications"
	@echo "  open         Launch the installed app"
	@echo "  lint         Run ESLint, Prettier, rustfmt and Clippy checks"
	@echo "  format       Format TypeScript, Markdown, JSON and Rust"
	@echo "  check        Run lint plus the TypeScript type-checker"
	@echo "  clean        Remove build output"

dev:
	pnpm dev

build:
	pnpm build

package:
	pnpm tauri build --bundles app

dmg:
	pnpm tauri build --bundles dmg,app

linux:
	pnpm tauri build --bundles appimage,deb

win:
	pnpm tauri build --bundles nsis

debug:
	pnpm tauri build --debug --bundles app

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

lint:
	pnpm lint
	pnpm format:check
	pnpm lint:rust
	pnpm format:rust:check

format:
	pnpm format
	pnpm format:rust

check: lint
	pnpm typecheck

clean:
	rm -rf dist src-tauri/target
