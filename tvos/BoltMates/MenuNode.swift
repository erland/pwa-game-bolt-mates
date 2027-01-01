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
    /// Buttons in each column.
    private let rows: Int
    private(set) var focus: Int
    /// What Back/Menu and B do here; nothing on the title and win screens.
    let back: (() -> Void)?

    /// `full` is the look of the title and end screens: covering the board, with the two robots.
    init(title: String, items: [Item], focus: Int = 0, footer: String, size: CGSize,
         full: Bool = false, text: String = "", lines: [String] = [], back: (() -> Void)? = nil) {
        self.items = items
        self.focus = min(max(focus, 0), items.count - 1)
        self.back = back
        // Long lists go in two columns; scrolling can come when there are many more levels.
        rows = items.count > 10 ? (items.count + 1) / 2 : items.count
        super.init()

        let shade = SKSpriteNode(
            color: full ? Palette.background : Palette.shade,
            size: size
        )
        addChild(shade)

        let columns = items.count > rows ? 2 : 1
        let spacing = min(96, (full ? 420 : 700) / CGFloat(rows))
        // Lines of text push the buttons further down.
        let top = !lines.isEmpty ? -160 : full ? -40 : spacing * CGFloat(rows - 1) / 2 - 20
        if full {
            for (number, x) in [CGFloat(-90), 90].enumerated() {
                let bot = robot(number: number)
                bot.position = CGPoint(x: x, y: 340)
                addChild(bot)
            }
            addChild(label(title, size: 96, color: Palette.text, y: 190))
            addChild(label(text, size: 34, color: Palette.dimText, y: 90))
        } else {
            addChild(label(title, size: 64, color: Palette.text, y: lines.isEmpty ? top + 130 : 370))
        }
        for (i, line) in lines.enumerated() {
            addChild(label(line, size: 34, color: Palette.text, y: 260 - CGFloat(i) * 60))
        }
        for (i, item) in items.enumerated() {
            let button = SKShapeNode(rectOf: CGSize(width: 640, height: spacing - 16), cornerRadius: 18)
            button.position = CGPoint(
                x: (CGFloat(i / rows) - CGFloat(columns - 1) / 2) * 680,
                y: top - CGFloat(i % rows) * spacing
            )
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
        let node = Art.sprite("robot-\(number + 1)-full", size: 170)
        node.zRotation = number == 0 ? .pi / 2 : -.pi / 2
        let up = SKAction.moveBy(x: 0, y: 18, duration: 0.7)
        up.timingMode = .easeInEaseOut
        let down = up.reversed()
        node.run(.repeatForever(.sequence(number == 0 ? [up, down] : [down, up])))
        return node
    }

    /// Up and down step through the list; left and right also jump between two columns.
    func moveFocus(_ direction: Direction) {
        let sideways = items.count > rows ? rows : 1
        let step: Int
        switch direction {
        case .up: step = -1
        case .down: step = 1
        case .left: step = -sideways
        case .right: step = sideways
        }
        focus = ((focus + step) % items.count + items.count) % items.count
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
