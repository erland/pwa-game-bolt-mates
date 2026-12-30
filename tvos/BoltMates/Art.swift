import SpriteKit
import UIKit

/// The drawings from art/, rendered to PNG with `npm run build:art`.
enum Art {
    private static var cache: [String: SKTexture] = [:]

    static func texture(_ name: String) -> SKTexture {
        if let texture = cache[name] { return texture }
        assert(UIImage(named: name) != nil, "Missing drawing \(name). Run: npm run build:art")
        let texture = SKTexture(imageNamed: name)
        cache[name] = texture
        return texture
    }

    static func sprite(_ name: String, size: CGFloat) -> SKSpriteNode {
        SKSpriteNode(texture: texture(name), size: CGSize(width: size, height: size))
    }
}
