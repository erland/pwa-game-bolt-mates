import SpriteKit

/// A sliding door seen from above: two leaves that disappear into the posts at its ends.
final class DoorNode: SKNode {
    private let side: CGFloat
    private let leaves: [SKSpriteNode]
    private let tag: SKSpriteNode
    /// How the first leaf moves when the door opens; the second one moves the other way.
    private let slide: CGVector
    private var isOpen: Bool

    /// `upright`: walls above and below, so the passage runs sideways.
    init(id: String, upright: Bool, side: CGFloat, open: Bool) {
        self.side = side
        let way = upright ? "v" : "h"
        leaves = [Art.sprite("door-\(id)-leaf-\(way)", size: side), Art.sprite("door-\(id)-leaf2-\(way)", size: side)]
        tag = Art.sprite("door-\(id)-tag", size: side)
        slide = upright ? CGVector(dx: 0, dy: side * 0.38) : CGVector(dx: side * 0.38, dy: 0)
        isOpen = open
        super.init()

        addChild(Art.sprite("door-\(id)-track-\(way)", size: side))
        let crop = SKCropNode()
        crop.maskNode = SKSpriteNode(color: .white, size: CGSize(width: side, height: side))
        crop.zPosition = 0.1
        leaves.forEach(crop.addChild)
        addChild(crop)
        let posts = Art.sprite("door-\(id)-post-\(way)", size: side)
        posts.zPosition = 0.2
        addChild(posts)
        tag.zPosition = 0.3
        addChild(tag)

        for (leaf, position) in zip(leaves, positions) { leaf.position = position }
        tag.alpha = open ? 0 : 1
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    private var positions: [CGPoint] {
        let open: CGFloat = isOpen ? 1 : 0
        return [CGPoint(x: slide.dx * open, y: slide.dy * open), CGPoint(x: -slide.dx * open, y: -slide.dy * open)]
    }

    func setOpen(_ open: Bool) {
        guard open != isOpen else { return }
        isOpen = open
        for (leaf, position) in zip(leaves, positions) {
            leaf.run(.move(to: position, duration: 0.22), withKey: "slide")
        }
        tag.run(.fadeAlpha(to: open ? 0 : 1, duration: 0.22), withKey: "fade")
    }
}
