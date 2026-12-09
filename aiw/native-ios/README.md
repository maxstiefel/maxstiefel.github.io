# Observatory for iPhone and iPad

The native app keeps invitations together on your device. A ClimateCheck invitation opens the shared model portfolio. A review invitation opens the article or model room selected by its owner. The hosted workspace shows the latest published version and connects to the same live discussion as the desktop site.

In the owner workspace, choose **Preview views**, select a reviewer audience, and tap **Open preview in new window**. Use **Windows** at the top to return to the owner page, switch between open papers and ClimateCheck, or close an individual preview.

## Open a workspace

1. Open **Observatory**, tap **Add workspace**, and select **Invitation link**.
2. Paste the complete invitation. Give the workspace a name you will recognize, such as *Flood review*, then tap **Save**.
3. Tap the saved workspace to open it. **Done** returns to the list. Swipe left on a workspace and tap **Forget** to remove its saved invitation from this device.

A ClimateCheck colleague who received a key on its own can choose **ClimateCheck key**. The owner can choose **Owner key** and enter their own key. The app saves invitations in this device’s Keychain. The Observatory checks the supplied credential when it opens a workspace.

## Build and distribute

Open `AIW Observatory.xcodeproj` in Xcode 26 or later with the iOS 26 SDK or later. Select the **AIW Observatory** scheme and an iPhone simulator, then run the app. The deployment target is iOS 16.4.

The GitHub Actions workflow **Build Observatory for iOS** runs the invitation tests, builds an unsigned iOS device archive, and installs and launches a separate simulator build. Its downloadable artifacts include both builds and a screenshot of the simulator launch. The unsigned device archive is for build verification.

For installation on colleagues’ iPhones, select your Apple Developer Program team in **Signing & Capabilities**. Use the bundle identifier registered for the app in App Store Connect. Choose **Any iOS Device**, select **Product → Archive**, and upload the signed build from Organizer. In App Store Connect, submit the build for external beta review and invite your group in TestFlight. Colleagues will need the TestFlight invitation and their own Observatory workspace invitation. [Apple’s TestFlight guide](https://developer.apple.com/testflight/)
