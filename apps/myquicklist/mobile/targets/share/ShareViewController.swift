import SwiftUI
import UIKit

/// The extension's entry point: hosts the SwiftUI screen and ends the request when it asks to close.
final class ShareViewController: UIViewController {
  private var closed = false

  override func viewDidLoad() {
    super.viewDidLoad()
    // A swipe-down would throw away the text and neither complete nor cancel the request; Cancel is on screen.
    isModalInPresentation = true
    let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
    let model = ShareModel(items: items) { [weak self] reason in self?.finish(reason) }
    let host = UIHostingController(rootView: ShareView(model: model))
    addChild(host)
    host.view.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(host.view)
    NSLayoutConstraint.activate([
      host.view.topAnchor.constraint(equalTo: view.topAnchor),
      host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
    ])
    host.didMove(toParent: self)
  }

  private func finish(_ reason: ShareCloseReason) {
    // Done twice, or Done then Cancel, must not end the request twice.
    guard !closed else { return }
    closed = true
    switch reason {
    case .saved, .finished:
      extensionContext?.completeRequest(returningItems: nil)
    case .cancelled:
      extensionContext?.cancelRequest(withError: NSError(domain: NSCocoaErrorDomain, code: NSUserCancelledError))
    }
  }
}
