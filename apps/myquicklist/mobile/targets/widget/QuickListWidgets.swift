import SwiftUI
import WidgetKit

@main
struct QuickListWidgets: WidgetBundle {
  var body: some Widget {
    JotWidget()
    QuickLinksWidget()
    if #available(iOS 18.0, *) {
      JotControl()
      OpenControl()
    }
  }
}
