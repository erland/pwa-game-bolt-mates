/// What a player wants to do, independent of device. `player` is 0 or 1.
enum InputAction: Equatable {
    case direction(player: Int, Direction, first: Bool)
    /// The "Använd" button; confirms in menus.
    case use(player: Int)
    case switchRobot
    /// Leaves a menu; does nothing while playing.
    case back
    case restart
    case menu
}
