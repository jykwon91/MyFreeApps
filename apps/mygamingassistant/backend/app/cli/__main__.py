"""Package entry point: ``python -m app.cli`` runs the package's ``main()``.

``app.cli`` is a package, so ``-m`` needs this module; the ``__name__`` guard in ``__init__.py``
never fires for a package, and without this file the documented command fails with "'app.cli' is a
package and cannot be directly executed".
"""
from app.cli import main

if __name__ == "__main__":
    main()
