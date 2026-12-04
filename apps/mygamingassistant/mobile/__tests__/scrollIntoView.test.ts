import type { ComponentRef } from "react";
import type { ScrollView, View } from "react-native";
import { scrollIntoView } from "../src/utils/scrollIntoView";

it("scrolls to where the target sits in the scrolling content", () => {
  const content = {} as ComponentRef<typeof View>;
  const scrollView = { scrollTo: jest.fn() };
  const measureLayout = jest.fn((_relativeTo: unknown, onSuccess: (x: number, y: number) => void) => onSuccess(0, 640));
  scrollIntoView(scrollView as unknown as ComponentRef<typeof ScrollView>, content, { measureLayout } as unknown as ComponentRef<typeof View>);
  expect(measureLayout).toHaveBeenCalledWith(content, expect.any(Function));
  expect(scrollView.scrollTo).toHaveBeenCalledWith({ y: 640, animated: false });
});
