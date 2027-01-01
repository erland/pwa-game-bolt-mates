import SpriteKit

/// What each robot can do right now, in a row under the board.
final class StatusNode: SKNode {
    private var shown = ""

    func show(_ robots: [Robot], active: Int?) {
        // Building it again takes time, so only when something in it has changed.
        let next = robots.map { "\($0.module) \($0.carried) \($0.small)" }.joined(separator: "|") + "|\(active ?? -1)"
        guard next != shown else { return }
        shown = next
        removeAllChildren()
        for (i, robot) in robots.enumerated() {
            let item = item(for: robot, number: i, active: active == i)
            item.position.x = (CGFloat(i) - 0.5) * 540
            addChild(item)
        }
    }

    /// The robot's module, or what stops it from using one.
    private func item(for robot: Robot, number: Int, active: Bool) -> SKNode {
        let node = SKNode()
        let frame = SKShapeNode(rectOf: CGSize(width: 520, height: 70), cornerRadius: 20)
        frame.strokeColor = active ? Palette.ring : Palette.button
        frame.lineWidth = 4
        node.addChild(frame)

        let picture = Art.sprite("robot-\(number + 1)-full", size: 60)
        picture.position.x = -215
        node.addChild(picture)
        if robot.module != "none" {
            let module = Art.sprite("module-\(robot.module)", size: 52)
            module.position.x = -148
            node.addChild(module)
        }

        let label = SKLabelNode(fontNamed: Fonts.regular)
        label.text = robot.carried ? "Blir buren" : robot.small ? "Liten: orkar ingenting" : description(of: robot.module)
        label.fontSize = 28
        label.fontColor = Palette.text
        label.horizontalAlignmentMode = .left
        label.verticalAlignmentMode = .center
        label.position.x = -110
        node.addChild(label)
        return node
    }

    private func description(of module: String) -> String {
        switch module {
        case "magnet": return "Magnet: drar lådor"
        case "piston": return "Kolv: skjuter iväg lådor"
        case "lift": return "Lyft: bär kollegan"
        case "lantern": return "Lykta: lyser fram golv"
        case "ice": return "Isstråle: fryser golv"
        default: return "Ingen modul"
        }
    }
}
