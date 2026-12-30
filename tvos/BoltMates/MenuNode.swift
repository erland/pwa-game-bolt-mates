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
    /// What Back/Menu and B do here; nothing on the title and win screens.
    let back: (() -> Void)?

    /// `full` is the look of the title and end screens: covering the board, with the two robots.
    init(title: String, items: [Item], focus: Int = 0, footer: String, size: CGSize,
         full: Bool = false, text: String = "", back: (() -> Void)? = nil) {
        self.items = items
        self.focus = min(max(focus, 0), items.count - 1)
        self.back = back
        super.init()

        let shade = SKSpriteNode(
            color: full ? Palette.background : UIColor(hex: 0x0a0c12).withAlphaComponent(0.88),
            size: size
        )
        addChild(shade)

        // Long lists shrink to fit; scrolling can come when there are many more levels.
        let spacing = min(96, (full ? 420 : 700) / CGFloat(items.count))
        let top = full ? -40 : spacing * CGFloat(items.count - 1) / 2 - 20
        if full {
            for (number, x) in [CGFloat(-90), 90].enumerated() {
                let bot = robot(number: number)
                bot.position = CGPoint(x: x, y: 340)
                addChild(bot)
            }
            addChild(label(title, size: 96, color: Palette.text, y: 190))
            addChild(label(text, size: 34, color: Palette.dimText, y: 90))
        } else {
            addChild(label(title, size: 64, color: Palette.text, y: top + 130))
        }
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

    /// A bobbing robot looking towards the other one.
    private func robot(number: Int) -> SKNode {
        let node = SKShapeNode(rectOf: CGSize(width: 130, height: 130), cornerRadius: 32)
        node.fillColor = Palette.robots[number]
        node.strokeColor = .clear
        for y in [CGFloat(-24), 24] {
            let eye = SKShapeNode(circleOfRadius: 13)
            eye.fillColor = Palette.ink
            eye.strokeColor = .clear
            eye.position = CGPoint(x: number == 0 ? 28 : -28, y: y)
            node.addChild(eye)
        }
        let up = SKAction.moveBy(x: 0, y: 18, duration: 0.7)
        up.timingMode = .easeInEaseOut
        let down = up.reversed()
        node.run(.repeatForever(.sequence(number == 0 ? [up, down] : [down, up])))
        return node
    }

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
