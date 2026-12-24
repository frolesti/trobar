import UIKit
import UserNotifications
import UserNotificationsUI
import CoreText

final class NotificationViewController: UIViewController, UNNotificationContentExtension {
    private let scroll = UIScrollView()
    private let stack = UIStackView()
    private let headline = UILabel()
    private let subtitle = UILabel()
    private let body = UILabel()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 122 / 255, green: 0, blue: 51 / 255, alpha: 1)
        for name in ["Barlow_400Regular", "Barlow_600SemiBold"] {
            if let url = Bundle.main.url(forResource: name, withExtension: "ttf") {
                CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
            }
        }
        configure(headline, font: "Barlow-SemiBold", size: 20, style: .headline)
        configure(subtitle, font: "Barlow-SemiBold", size: 16, style: .subheadline)
        configure(body, font: "Barlow-Regular", size: 16, style: .body)
        headline.accessibilityTraits.insert(.header)
        stack.axis = .vertical
        stack.spacing = 8
        [headline, subtitle, body].forEach { stack.addArrangedSubview($0) }
        scroll.alwaysBounceVertical = false
        scroll.translatesAutoresizingMaskIntoConstraints = false
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(scroll)
        scroll.addSubview(stack)
        NSLayoutConstraint.activate([
            scroll.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            scroll.topAnchor.constraint(equalTo: view.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor, constant: -20),
            stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: 16),
            stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -16),
            stack.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor, constant: -40),
        ])
    }

    private func configure(_ label: UILabel, font: String, size: CGFloat, style: UIFont.TextStyle) {
        let base = UIFont(name: font, size: size) ?? UIFont.systemFont(ofSize: size)
        label.font = UIFontMetrics(forTextStyle: style).scaledFont(for: base)
        label.adjustsFontForContentSizeCategory = true
        label.numberOfLines = 0
        label.textColor = .white
    }

    func didReceive(_ notification: UNNotification) {
        loadViewIfNeeded()
        let content = notification.request.content
        for (label, text) in [(headline, content.title), (subtitle, content.subtitle), (body, content.body)] {
            label.text = text
            label.isHidden = text.isEmpty
        }
        view.setNeedsLayout()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let width = view.bounds.width
        guard width > 40 else { return }
        let target = CGSize(width: width - 40, height: UIView.layoutFittingCompressedSize.height)
        let textHeight = stack.systemLayoutSizeFitting(target, withHorizontalFittingPriority: .required,
                                                       verticalFittingPriority: .fittingSizeLevel).height
        let height = min(max(textHeight + 32, 80), 440)
        if abs(preferredContentSize.height - height) > 1 {
            preferredContentSize = CGSize(width: width, height: height)
        }
    }
}
