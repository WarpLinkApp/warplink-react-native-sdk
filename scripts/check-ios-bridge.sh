#!/usr/bin/env bash
# Compile the REAL iOS bridge source against the REAL WarpLink SDK.
#
# Why this exists: nothing else compiles ios/WarpLinkModule.swift or
# ios/WarpLinkModule+Referral.swift and ios/WarpLinkModule+ClearAttribution.swift. The package's CI runs tsc, oxlint, jest and
# tsup, none of which read Swift, so a bridge that referenced a property the
# core SDK does not define shipped clean through every check. This catches
# exactly that: the bridge's use of the WarpLink API.
#
# React itself is stubbed. The stub only has to satisfy the compiler for the few
# symbols the bridge subclasses and calls, and React drift is caught by a real
# app build anyway. The WarpLink API is what actually drifts, and that half is
# the real package, resolved from source.
#
# It also RUNS the bridge's own tests. Compiling proves the bridge still fits
# the SDK; the tests prove it still behaves when two threads touch it at once,
# which is the half a compile can never see. The Android bridge check was grown
# the same way for the same reason.
#
# NOT under ThreadSanitizer, and that is measured rather than assumed. On this
# toolchain (Swift 6.2.3, Xcode 26.2) `swift test --sanitize=thread` kills the
# XCTest runner with signal 11 on source that passes cleanly without it, so the
# sanitizer reports its own crash and nothing else. It is not needed here: the
# unsynchronised bridge crashed the runner without any sanitizer, because a torn
# read of an Optional<String> is an ARC over-release, and that is the red result
# warplink-nmyq was fixed against.
set -euo pipefail

SDK_PATH="${WARPLINK_IOS_SDK_PATH:-$(cd "$(dirname "$0")/../../warplink-ios-sdk" && pwd)}"
RN_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BRIDGE="$RN_ROOT/ios/WarpLinkModule.swift"
BRIDGE_REFERRAL="$RN_ROOT/ios/WarpLinkModule+Referral.swift"
BRIDGE_CLEAR="$RN_ROOT/ios/WarpLinkModule+ClearAttribution.swift"
BRIDGE_SERIALIZATION="$RN_ROOT/ios/WarpLinkModule+Serialization.swift"
BRIDGE_ERRORS="$RN_ROOT/ios/WarpLinkModule+Errors.swift"
BRIDGE_CONFIGURE="$RN_ROOT/ios/WarpLinkModule+Configure.swift"
BRIDGE_STATUS="$RN_ROOT/ios/WarpLinkModule+Status.swift"
BRIDGE_TETHER="$RN_ROOT/ios/WarpLinkModule+Tether.swift"
BRIDGE_TRIAL="$RN_ROOT/ios/WarpLinkModule+Trial.swift"
BRIDGE_PASTE_VIEW="$RN_ROOT/ios/WarpLinkPasteButtonView.swift"
BRIDGE_PASTE_MANAGER="$RN_ROOT/ios/WarpLinkPasteButtonManager.swift"
BRIDGE_TESTS="$RN_ROOT/ios-tests"

if [ ! -d "$SDK_PATH" ]; then
  echo "iOS SDK not found at $SDK_PATH. Set WARPLINK_IOS_SDK_PATH." >&2
  exit 1
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/Sources/React" "$WORK/Sources/Bridge" "$WORK/Tests/BridgeTests"

cat > "$WORK/Package.swift" <<EOF
// swift-tools-version:5.9
import PackageDescription
let package = Package(
    name: "BridgeCompileCheck",
    platforms: [.iOS(.v15), .macOS(.v13)],
    dependencies: [.package(path: "$SDK_PATH")],
    targets: [
        .target(name: "React"),
        .target(name: "Bridge", dependencies: ["React", .product(name: "WarpLink", package: "warplink-ios-sdk")]),
        .testTarget(name: "BridgeTests", dependencies: ["Bridge"]),
    ]
)
EOF

# Minimal stand-ins for the only React symbols the bridge touches.
cat > "$WORK/Sources/React/React.swift" <<'EOF'
import Foundation

public typealias RCTPromiseResolveBlock = (Any?) -> Void
public typealias RCTPromiseRejectBlock = (String?, String?, Error?) -> Void

open class RCTEventEmitter: NSObject {
    open class func requiresMainQueueSetup() -> Bool { false }
    open func supportedEvents() -> [String] { [] }
    open func startObserving() {}
    open func stopObserving() {}
    open func sendEvent(withName name: String, body: Any?) {}
}

public typealias RCTDirectEventBlock = ([AnyHashable: Any]?) -> Void

#if canImport(UIKit)
import UIKit

open class RCTViewManager: NSObject {
    open class func requiresMainQueueSetup() -> Bool { false }
    open func view() -> UIView! { UIView() }
}
#endif
EOF

cp "$BRIDGE" "$WORK/Sources/Bridge/WarpLinkModule.swift"
cp "$BRIDGE_REFERRAL" "$WORK/Sources/Bridge/WarpLinkModule+Referral.swift"
cp "$BRIDGE_CLEAR" "$WORK/Sources/Bridge/WarpLinkModule+ClearAttribution.swift"
cp "$BRIDGE_SERIALIZATION" "$WORK/Sources/Bridge/WarpLinkModule+Serialization.swift"
cp "$BRIDGE_ERRORS" "$WORK/Sources/Bridge/WarpLinkModule+Errors.swift"
cp "$BRIDGE_CONFIGURE" "$WORK/Sources/Bridge/WarpLinkModule+Configure.swift"
cp "$BRIDGE_STATUS" "$WORK/Sources/Bridge/WarpLinkModule+Status.swift"
cp "$BRIDGE_TETHER" "$WORK/Sources/Bridge/WarpLinkModule+Tether.swift"
cp "$BRIDGE_TRIAL" "$WORK/Sources/Bridge/WarpLinkModule+Trial.swift"
cp "$BRIDGE_PASTE_VIEW" "$WORK/Sources/Bridge/WarpLinkPasteButtonView.swift"
cp "$BRIDGE_PASTE_MANAGER" "$WORK/Sources/Bridge/WarpLinkPasteButtonManager.swift"
if [ -d "$BRIDGE_TESTS" ]; then
  cp "$BRIDGE_TESTS"/*.swift "$WORK/Tests/BridgeTests/"
fi

cd "$WORK"
swift build --target Bridge 2>&1
echo "iOS bridge compiles against the real WarpLink SDK."

# The paste button is UIKit only, so the macOS build above skips it. Build the
# whole bridge again for an iOS destination, where those files are compiled.
echo "Compiling the iOS bridge, paste button included, for the iOS Simulator."
xcodebuild build -scheme BridgeCompileCheck-Package \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$WORK/plain" -quiet 2>&1
echo "iOS bridge, paste button included, compiles for the iOS Simulator."

if [ -n "$(ls -A "$WORK/Tests/BridgeTests" 2>/dev/null)" ]; then
  echo "Running the iOS bridge tests."
  swift test 2>&1
  echo "iOS bridge tests pass."
fi
