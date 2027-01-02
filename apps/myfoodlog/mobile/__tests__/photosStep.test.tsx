import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { REMOVE_BADGE_SIZE } from "../src/constants/photos";
import { TEST_IDS } from "../src/constants/testIds";
import PhotosStep from "../src/features/logVisit/PhotosStep";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("expo-image-picker", () => ({}));
jest.mock("../src/utils/photoFiles", () => ({ holdPhoto: jest.fn(), releaseHeldPhoto: jest.fn(), releasePhotosOf: jest.fn(), photoFormFor: jest.fn(), sweepOrphanedPhotos: jest.fn() }));
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

const PHOTO = { client_id: "photo-1", file_uri: "file:///docs/photo-1.jpg", taken_at: null };

afterEach(resetScreenStore);

describe("the remove button on an attached photo", () => {
  it("is a full 44 x 44 touch target around a smaller visible mark, and removes the photo", async () => {
    const onRemoved = jest.fn();
    await renderScreen(<PhotosStep disabled={false} onAdded={jest.fn()} onRemoved={onRemoved} photos={[PHOTO]} />);

    const button = screen.getByTestId(TEST_IDS.removePhoto("photo-1"));
    const frame = StyleSheet.flatten(button.props.style);
    expect(frame.width).toBeGreaterThanOrEqual(44);
    expect(frame.height).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(screen.getByTestId(TEST_IDS.removePhotoBadge("photo-1")).props.style)).toMatchObject({ width: REMOVE_BADGE_SIZE, height: REMOVE_BADGE_SIZE });

    await fireEvent.press(button);
    expect(onRemoved).toHaveBeenCalledWith("photo-1");
  });
});
