import GameController
import SpriteKit

/// A `GCEventViewController` so that controller buttons reach the game only, not the tvOS
/// focus engine. That includes the Menu/Back button, which opens the game's own menu. Only on
/// the title screen is the system let in, so that Back leaves the app as tvOS users expect.
final class GameViewController: GCEventViewController {
    private let scene = GameScene(size: CGSize(width: 1920, height: 1080))

    private var systemBack: DispatchWorkItem?

    override func loadView() {
        view = SKView(frame: UIScreen.main.bounds)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        controllerUserInteractionEnabled = false
        scene.scaleMode = .aspectFit
        scene.onTitleScreen = { [weak self] in self?.letSystemHandleBack($0) }
        (view as? SKView)?.presentScene(scene)
    }

    private func letSystemHandleBack(_ allowed: Bool) {
        systemBack?.cancel()
        guard allowed else {
            controllerUserInteractionEnabled = false
            return
        }
        // A little later, so that the press that brought us here does not also leave the app.
        let work = DispatchWorkItem { [weak self] in self?.controllerUserInteractionEnabled = true }
        systemBack = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: work)
    }

    func releaseInput() {
        scene.releaseInput()
    }
}
