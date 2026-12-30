import Foundation
import React
import WarpLink

/// The free trial report, bridged. The native SDK owns every decision.
extension WarpLinkModule {

  /// Resolves the answer by its wire name. Not counted is an answer, not an error.
  @objc func trialStarted(
    _ userId: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    WarpLink.trialStarted(userId: userId) { result in
      switch result {
      case .success(let answer):
        resolve(answer.rawValue)
      case .failure(let error):
        self.rejectWithWarpLinkError(error, rejecter: reject)
      }
    }
  }

  /// The clock behind the limit on a held claim or trial report, so both
  /// platforms time it natively. Android has to: see the Android bridge.
  @objc func resolveAfter(
    _ milliseconds: Double,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.asyncAfter(deadline: .now() + milliseconds / 1_000) {
      resolve(nil)
    }
  }
}
