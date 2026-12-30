import XCTest

@testable import Bridge

/// JavaScript times the limit on a held claim or trial report with this, so
/// both platforms run it on a native clock.
final class WarpLinkModuleResolveAfterTests: XCTestCase {

  func testResolvesOnceTheTimeHasPassed() {
    let resolved = expectation(description: "resolved")
    let start = DispatchTime.now().uptimeNanoseconds
    var elapsed: UInt64 = 0

    WarpLinkModule().resolveAfter(
      200,
      resolver: { _ in
        elapsed = DispatchTime.now().uptimeNanoseconds - start
        resolved.fulfill()
      },
      rejecter: { _, _, _ in XCTFail("resolveAfter must never reject") }
    )

    wait(for: [resolved], timeout: 60)
    XCTAssertGreaterThanOrEqual(elapsed, 200_000_000)
  }
}
