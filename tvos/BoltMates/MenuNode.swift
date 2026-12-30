import SpriteKit

/// A column of buttons over a dimmed board. Drawn by the game itself, so that every controller
/// can navigate it the same way.
final class MenuNode: SKNode {
    struct Item {
        let title: String
        let choose: () -> Void
    }

    private let items: [Item]
    private var buttons: [SKShapeNode] = []
    private(set) var focus: Int

    init(title: String, items: [Item], focus: Int = 0, footer: String, size: CGSize) {
        self.items = items
        self.focus = min(max(focus, 0), items.count - 1)
        super.init()

        let shade = SKSpriteNode(color: UIColor(hex: 0x0a0c12).withAlphaComponent(0.88), size: size)
        addChild(shade)

        // Long lists shrink to fit; scrolling can come when there are many more levels.
        let spacing = min(96, 700 / CGFloat(items.count))
        let top = spacing * CGFloat(items.count - 1) / 2 - 20
        addChild(label(title, size: 64, color: Palette.text, y: top + 130))
        for (i, item) in items.enumerated() {
            let button = SKShapeNode(rectOf: CGSize(width: 640, height: spacing - 16), cornerRadius: 18)
            button.position.y = top - CGFloat(i) * spacing
            button.addChild(label(item.title, size: 36, color: Palette.text, y: 0))
            addChild(button)
            buttons.append(button)
        }
        addChild(label(footer, size: 28, color: Palette.dimText, y: -size.height / 2 + 70))
        highlight()
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    func moveFocus(_ step: Int) {
        focus = (focus + step + items.count) % items.count
        highlight()
    }

    func choose() {
        items[focus].choose()
    }

    private func highlight() {
        for (i, button) in buttons.enumerated() {
            let focused = i == focus
            button.fillColor = focused ? Palette.buttonEdge : Palette.button
            button.strokeColor = focused ? .white : Palette.buttonEdge
            button.lineWidth = focused ? 5 : 2
            button.setScale(focused ? 1.05 : 1)
        }
    }

    private func label(_ text: String, size: CGFloat, color: UIColor, y: CGFloat) -> SKLabelNode {
        let node = SKLabelNode(fontNamed: Fonts.bold)
        node.text = text
        node.fontSize = size
        node.fontColor = color
        node.verticalAlignmentMode = .center
        node.position.y = y
        return node
    }
}
