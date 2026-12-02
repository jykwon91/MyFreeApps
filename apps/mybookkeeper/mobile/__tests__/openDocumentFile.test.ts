import { openAttachmentFile } from "../src/features/documents/openDocumentFile";

const mockDownload = jest.fn();
const mockDelete = jest.fn();
const mockShare = jest.fn();

jest.mock("expo-file-system", () => {
  class Directory {
    exists = true;
    create() {}
    delete() {}
  }
  class File {
    uri: string;
    exists = true;
    static downloadFileAsync = (...args: unknown[]) => mockDownload(...args);
    constructor(_directory: unknown, name: string) {
      this.uri = `file:///cache/${name}`;
    }
    delete() {
      mockDelete(this.uri);
    }
  }
  return { Directory, File, Paths: { cache: "cache" } };
});
jest.mock("expo-sharing", () => ({ shareAsync: (...args: unknown[]) => mockShare(...args) }));

beforeEach(() => {
  jest.clearAllMocks();
  mockDownload.mockResolvedValue({});
  mockShare.mockResolvedValue(undefined);
});

describe("openAttachmentFile", () => {
  it("names its cache copy by id with the file's extension, then removes it", async () => {
    await openAttachmentFile("https://files.example/a", { id: "a1", filename: "Lease.PDF", content_type: "application/pdf" });
    expect(mockShare).toHaveBeenCalledWith("file:///cache/a1.pdf", { mimeType: "application/pdf" });
    expect(mockDelete).toHaveBeenCalledWith("file:///cache/a1.pdf");
  });

  it("names it by id alone when the file name has no plain extension", async () => {
    await openAttachmentFile("https://files.example/a", { id: "a2", filename: "report.", content_type: "application/pdf" });
    expect(mockShare.mock.calls[0][0]).toBe("file:///cache/a2");
  });
});
