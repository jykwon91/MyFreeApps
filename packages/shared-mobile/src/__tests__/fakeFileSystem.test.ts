import { Directory, File, Paths, resetFakeFiles, setFakeFileSize } from "../../test-support/fakeFileSystem";

const from = () => new File(Paths.cache, "from.txt");
const to = () => new File(Paths.cache, "to.txt");

beforeEach(() => {
  resetFakeFiles();
  from().writeSync("new");
  setFakeFileSize(from().uri, 3);
});

describe("the fake file system's move", () => {
  it("takes the contents and size along, leaving nothing behind", () => {
    const file = from();
    file.moveSync(to());

    expect(file.uri).toBe(to().uri);
    expect(to().textSync()).toBe("new");
    expect(to().size).toBe(3);
    expect(from().exists).toBe(false);
    expect(from().size).toBe(0);
  });

  it("refuses to replace a file unless told to", () => {
    to().writeSync("old");

    expect(() => from().moveSync(to())).toThrow("destination already exists");
    expect(to().textSync()).toBe("old");

    from().moveSync(to(), { overwrite: true });
    expect(to().textSync()).toBe("new");
  });
});

describe("the fake file system's folder delete", () => {
  it("forgets the sizes of what was in it", () => {
    const folder = new Directory(Paths.cache, "folder");
    const inside = new File(folder, "a.txt");
    inside.create();
    setFakeFileSize(inside.uri, 5);

    folder.delete();
    inside.create();

    expect(inside.size).toBe(0);
  });
});
