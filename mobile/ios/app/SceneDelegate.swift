internal import Expo
internal import GoogleSignIn
internal import NaverThirdPartyLogin
internal import RNCKakaoUser
internal import UIKit

@objc(SceneDelegate)
class SceneDelegate: ExpoAppSceneDelegate {
  // OAuth callbacks must not reach Expo Router's D-day link handler.
  override func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
    for context in contexts {
      let url = context.url
      let info = Bundle.main.infoDictionary
      if url.scheme == info?["TringGoogleScheme"] as? String {
        _ = GIDSignIn.sharedInstance.handle(url)
      } else if url.scheme == info?["TringKakaoScheme"] as? String {
        if RNCKakaoUserUtil.isKakaoTalkLoginUrl(url) {
          _ = RNCKakaoUserUtil.handleOpen(url)
        }
      } else if url.scheme == info?["TringNaverScheme"] as? String {
        _ = NaverThirdPartyLoginConnection.getSharedInstance().application(
          UIApplication.shared, open: url, options: [:]
        )
      } else {
        super.scene(scene, openURLContexts: [context])
      }
    }
  }
}
