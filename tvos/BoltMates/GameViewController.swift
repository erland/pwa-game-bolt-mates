import GameController
import SpriteKit

/// A `GCEventViewController` so that controller buttons reach the game only, not the tvOS
/// focus engine. That includes the Menu/Back button, which opens the game's own menu.
final class GameViewController: GCEventViewController {
    private let scene = GameScene(size: CGSize(width: 1920, height: 1080))

    override func loadView() {
        view = SKView(frame: UIScreen.main.bounds)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        controllerUserInteractionEnabled = false
        scene.scaleMode = .aspectFit
        (view as? SKView)?.presentScene(scene)
    }

    func releaseInput() {
        scene.releaseInput()
    }
}
