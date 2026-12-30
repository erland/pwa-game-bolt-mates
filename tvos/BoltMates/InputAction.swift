/// What a player wants to do, independent of device. `player` is 0 or 1.
enum InputAction: Equatable {
    case direction(player: Int, Direction)
    /// The "Använd" button; confirms in menus.
    case use(player: Int)
    case switchRobot
    case undo
    case restart
    case menu
}
