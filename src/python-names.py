"""Finds names and arguments in changed Python code that do not exist.

Started by import-names.mjs as: python3 -I -S python-names.py  (JSON on standard input, JSON on standard output).
Only modules of Python itself are imported. Installed packages and the project are read as text and never run.
What this cannot decide is left out, so a clean answer means "nothing found".
"""
import ast
import contextlib
import difflib
import importlib
import inspect
import io
import json
import os
import pkgutil
import sys
import types

NEVER_IMPORT = {"antigravity", "this", "idlelib", "turtledemo", "test", "ensurepip", "pip", "__main__", "lib2to3"}
# Exists on another system only.
PLATFORM_MODULES = {"os", "signal", "socket", "select", "errno", "mmap", "resource", "fcntl", "termios", "stat", "subprocess", "ctypes", "asyncio", "multiprocessing", "time", "locale", "sys", "posix", "nt", "curses"}
PLATFORM_NAMES = set("startfile getuid geteuid getgid getegid getgroups setuid setgid setsid fork forkpty wait waitpid chown lchown chroot mkfifo mknod uname getloadavg sched_getaffinity sched_setaffinity killpg getpgid getpgrp setpgid openpty add_dll_directory memfd_create pidfd_open getrandom sendfile posix_fadvise posix_fallocate copy_file_range splice eventfd getxattr setxattr listxattr removexattr windll oledll cdll WinDLL OleDLL WinError GetLastError FormatError HRESULT WINFUNCTYPE get_last_error set_last_error DllCanUnloadNow DllGetClassObject STARTUPINFO getwindowsversion winver dllhandle abiflags ProactorEventLoop IocpProactor WindowsSelectorEventLoopPolicy WindowsProactorEventLoopPolicy SelectorEventLoop kqueue kevent epoll poll devpoll fromshare tzset clock_gettime clock_settime clock_getres pthread_getcpuclockid pthread_kill pthread_sigmask sigwait sigpending siginterrupt setitimer getitimer alarm pause popen_spawn_win32 SO_REUSEPORT AF_UNIX nl_langinfo bindtextdomain textdomain gettext setrlimit prlimit getandroidapilevel set_asyncgen_hooks getdlopenflags setdlopenflags lchflags chflags lchmod plock ctermid getlogin gettotalrefcount pypy_version_info pypy_translation_info mbcs_encode mbcs_decode oem_encode oem_decode".split())
GUARDS = {"ImportError", "ModuleNotFoundError", "AttributeError", "TypeError", "NameError", "Exception", "BaseException"}
OPEN = object()
UNKNOWN = object()


class Missing(Exception):
    def __init__(self, owner, name, near=()):
        self.owner, self.name, self.near = owner, name, list(near)


class StaticModule:
    def __init__(self, dotted, path, folder):
        self.dotted, self.path, self.folder = dotted, path, folder
        self.names, self.open, self.stars = {}, False, []

    def add(self, name, value):
        # A name with two definitions depends on the version or the system.
        self.names[name] = ("other",) if name in self.names else value


class Library:
    def __init__(self, roots):
        self.roots, self.cache, self.trees = roots, {}, {}

    def find(self, dotted, roots=None):
        key = (dotted, tuple(roots or ()))
        if key in self.cache:
            return self.cache[key]
        self.cache[key] = None
        parts = dotted.split(".")
        for root in roots or self.roots:
            base = os.path.join(root, *parts)
            sources = [name for name in (os.path.join(base, "__init__.py"), os.path.join(base, "__init__.pyi")) if os.path.isfile(name)]
            folder = base if os.path.isdir(base) else None
            if not sources:
                sources = [name for name in (base + ".py", base + ".pyi") if os.path.isfile(name)]
                folder = None if sources else folder
            if not sources and not folder:
                parent = os.path.dirname(base)
                try:
                    compiled = any(entry.startswith(parts[-1] + ".") and entry.endswith((".so", ".pyd", ".dylib")) for entry in os.listdir(parent))
                except OSError:
                    compiled = False
                if not compiled:
                    continue
            module = StaticModule(dotted, sources[0] if sources else None, folder)
            if not sources:
                module.open = True
            for source in sources:
                self.read(module, source)
            self.cache[key] = module
            break
        return self.cache[key]

    def read(self, module, path):
        try:
            with open(path, "rb") as handle:
                data = handle.read(3_000_000)
            tree = ast.parse(data)
        except (OSError, SyntaxError, ValueError, RecursionError, MemoryError):
            module.open = True
            return
        text = data.decode("utf-8", "replace")
        if any(mark in text for mark in ("globals()", "setattr(", "exec(", "locals()", "vars()", "sys.modules[", "__class__ =", "lazy_loader", "LazyModule", "__dict__")):
            module.open = True
        other = StaticModule(module.dotted, path, module.folder)
        self.body(other, tree.body)
        if other.open:
            module.open = True
        module.stars += other.stars
        for name, value in other.names.items():
            # A stub next to the source describes the same name.
            module.names[name] = value if name not in module.names else ("other",)

    def body(self, module, body):
        for node in body:
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                if node.name == "__getattr__":
                    module.open = True
                module.add(node.name, ("function", node))
            elif isinstance(node, ast.ClassDef):
                module.add(node.name, ("class", node, module))
            elif isinstance(node, ast.Import):
                for alias in node.names:
                    module.add(alias.asname or alias.name.split(".")[0], ("other",))
            elif isinstance(node, ast.ImportFrom):
                source = absolute(module.dotted, module.folder is not None, node)
                for alias in node.names:
                    if alias.name == "*":
                        module.stars.append(source)
                    else:
                        module.add(alias.asname or alias.name, ("from", source, alias.name))
            else:
                for child in ast.walk(node):
                    if isinstance(child, ast.Name) and isinstance(child.ctx, ast.Store):
                        module.add(child.id, ("other",))
                for field in ("body", "orelse", "finalbody"):
                    inner = getattr(node, field, None)
                    if isinstance(inner, list):
                        self.body(module, inner)
                for handler in getattr(node, "handlers", []):
                    self.body(module, handler.body)

    def attribute(self, module, name, roots=None, depth=0):
        """The value of module.name, UNKNOWN, or None when it is surely not there."""
        if depth > 12:
            return UNKNOWN
        if name in module.names:
            value = module.names[name]
            if value[0] != "from":
                return value
            if value[1] is None:
                return UNKNOWN
            source = self.find(value[1], roots)
            if source is None or source is module:
                return UNKNOWN
            found = self.attribute(source, value[2], roots, depth + 1)
            return UNKNOWN if found is None else found
        if module.folder and self.find(f"{module.dotted}.{name}", roots):
            return ("module", self.find(f"{module.dotted}.{name}", roots))
        if module.open or (name.startswith("__") and name.endswith("__")):
            return UNKNOWN
        for star in module.stars:
            source = self.find(star, roots) if star else None
            if source is None:
                return UNKNOWN
            found = self.attribute(source, name, roots, depth + 1)
            if found is not None:
                return found
        return None

    def near(self, module, name):
        return difflib.get_close_matches(name, [key for key in module.names if not key.startswith("_")], 3, 0.6)


def top_folder(folder):
    """The folder that holds the outermost package, and the dotted name of this folder in it."""
    parts = []
    while os.path.isfile(os.path.join(folder, "__init__.py")) and os.path.dirname(folder) != folder:
        folder, name = os.path.split(folder)
        parts.insert(0, name)
    return folder, ".".join(parts)


def absolute(dotted, is_package, node):
    if not node.level:
        return node.module
    parts = dotted.split(".") if dotted else []
    drop = node.level - (1 if is_package else 0)
    if drop > len(parts):
        return None
    base = parts[: len(parts) - drop]
    return ".".join(base + (node.module.split(".") if node.module else [])) or None


def live_import(dotted):
    top = dotted.split(".")[0]
    if top in NEVER_IMPORT or top not in sys.stdlib_module_names:
        return UNKNOWN
    try:
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            return importlib.import_module(dotted)
    except ModuleNotFoundError as error:
        parent, _, name = dotted.rpartition(".")
        if parent and error.name == dotted:
            owner = live_import(parent)
            if owner is UNKNOWN or hasattr(owner, name):
                return UNKNOWN
            raise Missing(parent, name, near_live(owner, name)) from None
        return UNKNOWN
    except BaseException:
        return UNKNOWN


def near_live(owner, name):
    names = {key for key in dir(owner) if not key.startswith("_")}
    names.update(item.name for item in pkgutil.iter_modules(getattr(owner, "__path__", None) or []) if not item.name.startswith("_"))
    return difflib.get_close_matches(name, sorted(names), 3, 0.6)


def live_attribute(owner, label, name):
    if not isinstance(owner, (types.ModuleType, type)):
        return UNKNOWN
    try:
        return getattr(owner, name)
    except AttributeError:
        pass
    except BaseException:
        return UNKNOWN
    if isinstance(owner, types.ModuleType):
        top = owner.__name__.split(".")[0]
        if name in PLATFORM_NAMES or (top in PLATFORM_MODULES and name.isupper()) or name.startswith("_"):
            return UNKNOWN
        if hasattr(owner, "__path__"):
            try:
                live_import(f"{owner.__name__}.{name}")
                return UNKNOWN
            except Missing:
                pass
    raise Missing(label, name, near_live(owner, name))


def parameters(value):
    """(positional, positional_only, keyword_only, required, takes_args, takes_kwargs), or None."""
    if isinstance(value, tuple):
        if value[0] == "class":
            node = value[1]
            made = [item for item in node.body if isinstance(item, ast.FunctionDef) and item.name in ("__init__", "__new__")]
            if node.decorator_list or node.keywords or len(made) != 1 or made[0].name != "__init__" or made[0].decorator_list:
                return None
            return from_ast(made[0].args, True)
        if value[0] == "function" and not value[1].decorator_list:
            return from_ast(value[1].args, False)
        return None
    if not callable(value):
        return None
    try:
        signature = inspect.signature(value)
    except (ValueError, TypeError):
        return None
    lists = {"positional": [], "only": [], "keyword": [], "required": set()}
    args = kwargs = False
    for item in signature.parameters.values():
        if item.kind is item.VAR_POSITIONAL:
            args = True
        elif item.kind is item.VAR_KEYWORD:
            kwargs = True
        else:
            # inspect itself uses "empty" as a default.
            if item.default is item.empty and getattr(value, "__module__", "") != "inspect":
                lists["required"].add(item.name)
            if item.kind is item.KEYWORD_ONLY:
                lists["keyword"].append(item.name)
            else:
                lists["positional"].append(item.name)
                if item.kind is item.POSITIONAL_ONLY:
                    lists["only"].append(item.name)
    return lists["positional"], lists["only"], lists["keyword"], lists["required"], args, kwargs


def from_ast(args, method):
    only = [item.arg for item in args.posonlyargs]
    positional = only + [item.arg for item in args.args]
    required = set(positional[: len(positional) - len(args.defaults)])
    required |= {item.arg for item, default in zip(args.kwonlyargs, args.kw_defaults) if default is None}
    if method:
        if not positional:
            return None
        required.discard(positional[0])
        only = [name for name in only if name != positional[0]]
        positional = positional[1:]
    return positional, only, [item.arg for item in args.kwonlyargs], required, args.vararg is not None, args.kwarg is not None


def check_call(call, value, label):
    shape = parameters(value)
    if shape is None:
        return None
    positional, only, keyword, required, takes_args, takes_kwargs = shape
    starred = any(isinstance(item, ast.Starred) for item in call.args)
    double = any(item.arg is None for item in call.keywords)
    named = [item.arg for item in call.keywords if item.arg]
    allowed = [name for name in positional + keyword if name not in only]
    if not takes_kwargs:
        for name in named:
            if name not in allowed:
                return name, f"{label}() takes no argument `{name}`.", difflib.get_close_matches(name, allowed, 3, 0.5) or allowed[:6]
    if not starred and not takes_args and len(call.args) > len(positional):
        return label, f"{label}() takes at most {len(positional)} positional argument{'' if len(positional) == 1 else 's'}; the call passes {len(call.args)}.", []
    if not starred and not double:
        given = set(positional[: len(call.args)]) | set(named)
        absent = [name for name in positional + keyword if name in required and name not in given]
        if absent:
            return absent[0], f"The call to {label}() leaves out the required argument `{absent[0]}`.", []
    return None


class File:
    def __init__(self, entry, library, project_roots):
        self.path, self.shown, self.lines = entry["path"], entry["shown"], set(entry["lines"])
        self.library, self.roots, self.problems, self.checked = library, project_roots, [], 0
        with open(self.path, "rb") as handle:
            self.tree = ast.parse(handle.read(3_000_000))
        # Per scope what a name means: 0 is the file, and every function has its own. "loose" holds names that some
        # code changes from a distance; those are not judged anywhere.
        self.bound, self.other, self.loose, self.guarded, self.scopes = {0: {}}, {0: set()}, set(), set(), {}
        self.collect(self.tree, False, (0,))

    def collect(self, node, guarded, scope):
        if guarded:
            self.guarded.add(id(node))
        bound, other = self.bound[scope[-1]], self.other[scope[-1]]
        if isinstance(node, ast.Import):
            for alias in node.names:
                name = alias.asname or alias.name.split(".")[0]
                bound.setdefault(name, set()).add((alias.name if alias.asname else alias.name.split(".")[0], None))
        elif isinstance(node, ast.ImportFrom):
            source = self.source(node)
            for alias in node.names:
                bound.setdefault(alias.asname or alias.name, set()).add((source, alias.name))
        elif isinstance(node, ast.Name):
            if isinstance(node.ctx, ast.Load):
                self.scopes[id(node)] = scope
            else:
                other.add(node.id)
        elif isinstance(node, ast.arg):
            other.add(node.arg)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            other.add(node.name)
        elif isinstance(node, ast.ExceptHandler) and node.name:
            other.add(node.name)
        elif isinstance(node, (ast.Global, ast.Nonlocal)):
            self.loose.update(node.names)
        elif type(node).__name__ in ("MatchAs", "MatchStar") and node.name:
            other.add(node.name)
        # The caller sets an attribute that did not exist: mocks and patches do this.
        if isinstance(node, ast.Attribute) and not isinstance(node.ctx, ast.Load):
            root = node
            while isinstance(root, ast.Attribute):
                root = root.value
            if isinstance(root, ast.Name):
                self.loose.add(root.id)
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            scope = (*scope, id(node))
            self.bound[id(node)], self.other[id(node)] = {}, set()
        for field, value in ast.iter_fields(node):
            for child in value if isinstance(value, list) else [value]:
                if isinstance(child, ast.AST):
                    self.collect(child, guarded or self.guards(node, field), scope)

    @staticmethod
    def guards(node, field):
        if isinstance(node, ast.Try) and field in ("body", "handlers", "orelse"):
            for handler in node.handlers:
                kinds = [handler.type] if not isinstance(handler.type, ast.Tuple) else handler.type.elts
                if any(kind is None or getattr(kind, "id", getattr(kind, "attr", None)) in GUARDS for kind in kinds):
                    return True
        if isinstance(node, (ast.If, ast.IfExp, ast.BoolOp, ast.While)):
            test = node if isinstance(node, ast.BoolOp) else node.test
            text = ast.dump(test)
            return any(word in text for word in ("version", "hasattr", "platform", "TYPE_CHECKING", "'name'", "getattr", "PY2", "PY3", "WINDOWS", "win"))
        if isinstance(node, (ast.With, ast.AsyncWith)) and field == "body":
            return any(word in ast.dump(item) for item in node.items for word in ("suppress", "raises", "assertRaises"))
        return False

    def source(self, node):
        if not node.level:
            return node.module
        here = os.path.dirname(self.path)
        for _ in range(node.level - 1):
            here = os.path.dirname(here)
        return "\0".join([here, node.module or ""])

    # A value is ("live", object) or ("static", StaticModule or description, roots), or UNKNOWN.
    def module(self, dotted):
        if dotted is None:
            return UNKNOWN
        if "\0" in dotted:
            here, name = dotted.split("\0")
            root, package = top_folder(here)
            full = ".".join(part for part in (package, name) if part)
            found = self.library.find(full, [root]) if full else None
            return ("static", ("module", found), [root]) if found else UNKNOWN
        top = dotted.split(".")[0]
        here = os.path.dirname(self.path)
        # A script can import what lies next to it; a file in a package cannot.
        beside = [] if os.path.isfile(os.path.join(here, "__init__.py")) else [here]
        in_folder = lambda root: os.path.isdir(os.path.join(root, top)) or os.path.isfile(os.path.join(root, top + ".py"))
        if top in sys.stdlib_module_names:
            if any(in_folder(root) for root in beside):
                return UNKNOWN
            found = live_import(dotted)
            return UNKNOWN if found is UNKNOWN else ("live", found)
        for root in [*beside, top_folder(here)[0], *self.roots]:
            if in_folder(root):
                found = self.library.find(dotted, [root])
                return ("static", ("module", found), [root]) if found else UNKNOWN
        found = self.library.find(dotted)
        if found:
            return ("static", ("module", found), None)
        owner, _, name = dotted.rpartition(".")
        while owner and not self.library.find(owner):
            owner, _, name = owner.rpartition(".")
        parent = self.library.find(owner) if owner else None
        if parent and parent.folder and not parent.open and self.library.attribute(parent, name) is None:
            raise Missing(owner, name, self.library.near(parent, name))
        return UNKNOWN

    def step(self, value, label, name):
        if value is UNKNOWN:
            return UNKNOWN
        if value[0] == "live":
            found = live_attribute(value[1], label, name)
            return UNKNOWN if found is UNKNOWN else ("live", found)
        inner, roots = value[1], value[2]
        if inner[0] != "module":
            return UNKNOWN
        found = self.library.attribute(inner[1], name, roots)
        if found is UNKNOWN:
            return UNKNOWN
        if found is None:
            raise Missing(label, name, self.library.near(inner[1], name))
        return ("static", found, roots)

    def value(self, node):
        name = node.id
        # The innermost function that gives the name a meaning decides.
        scope = next((at for at in reversed(self.scopes.get(id(node), (0,))) if name in self.bound[at] or name in self.other[at]), 0)
        targets = self.bound[scope].get(name)
        if not targets or len(targets) != 1 or name in self.other[scope] or name in self.loose:
            return UNKNOWN, name
        source, attribute = next(iter(targets))
        label = self.label(source)
        try:
            found = self.module(source)
            if attribute is not None:
                found = self.step(found, label, attribute)
                label = f"{label}.{attribute}"
        except Missing:
            # Reported at the import itself.
            return UNKNOWN, label
        return found, label

    @staticmethod
    def label(source):
        if source and "\0" in source:
            here, name = source.split("\0")
            return name or os.path.basename(here)
        return source or "?"

    def report(self, line, name, detail, near, kind):
        hint = f"Did you mean {', '.join(near)}?" if near else "Look up the real name before you use it."
        self.problems.append({"path": self.shown, "line": line, "name": name, "detail": detail, "suggestion": hint, "from": kind})

    def kind(self, value):
        return "python" if value is not UNKNOWN and value[0] == "live" else "source"

    def run(self):
        for node in ast.walk(self.tree):
            if id(node) in self.guarded:
                continue
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                self.imports(node)
            elif isinstance(node, ast.Attribute) and isinstance(node.ctx, ast.Load) and node.end_lineno in self.lines:
                self.chain(node)
            if isinstance(node, ast.Call) and self.lines.intersection(range(node.lineno, (node.end_lineno or node.lineno) + 1)):
                self.call(node)
        unique = {(item["line"], item["name"], item["detail"]): item for item in self.problems}
        return list(unique.values())

    def imports(self, node):
        for alias in node.names:
            line = getattr(alias, "lineno", node.lineno)
            if line not in self.lines or alias.name == "*":
                continue
            source = self.source(node) if isinstance(node, ast.ImportFrom) else alias.name
            standard = bool(source) and "\0" not in source and source.split(".")[0] in sys.stdlib_module_names
            self.checked += 1
            try:
                found = self.module(source)
                if isinstance(node, ast.ImportFrom):
                    self.step(found, self.label(source), alias.name)
            except Missing as error:
                self.report(line, f"{error.owner}.{error.name}", f"`{error.owner}` has no `{error.name}`.", error.near, "python" if standard else "source")

    def follow(self, node):
        names = []
        while isinstance(node, ast.Attribute):
            names.append(node.attr)
            node = node.value
        if not isinstance(node, ast.Name):
            return UNKNOWN, "", None
        found, label = self.value(node)
        for name in reversed(names):
            if found is UNKNOWN:
                return UNKNOWN, label, None
            before = found
            try:
                found = self.step(found, label, name)
            except Missing as error:
                return UNKNOWN, label, (error, self.kind(before))
            label = f"{label}.{name}"
        return found, label, None

    def chain(self, node):
        self.checked += 1
        _, _, missing = self.follow(node)
        if missing and missing[0].name == node.attr:
            error, kind = missing
            self.report(node.end_lineno, f"{error.owner}.{error.name}", f"`{error.owner}` has no `{error.name}`.", error.near, kind)

    def call(self, node):
        found, label, _ = self.follow(node.func)
        if found is UNKNOWN:
            return
        self.checked += 1
        wrong = check_call(node, found[1], label)
        if wrong:
            name, detail, near = wrong
            line = next((item.lineno for item in node.keywords if item.arg == name), node.lineno)
            if line in self.lines or node.lineno in self.lines:
                self.report(line, name if name == label else f"{label}({name})", detail, near, self.kind(found))


def main():
    if sys.version_info < (3, 10):
        print(json.dumps({"python": sys.version.split()[0], "tooOld": True, "problems": [], "checked": 0, "skipped": []}))
        return
    request = json.load(sys.stdin)
    sys.setrecursionlimit(5000)
    if request.get("ownSite"):
        import site
        request["site"] += [path for path in [*site.getsitepackages(), site.getusersitepackages()] if os.path.isdir(path)]
    library = Library(request["site"])
    problems, skipped, checked = [], [], 0
    for entry in request["files"]:
        try:
            file = File(entry, library, request["roots"])
            problems += file.run()
            checked += file.checked
        except SyntaxError as error:
            skipped.append({"path": entry["shown"], "reason": f"syntax error in line {error.lineno}: {error.msg}"})
        except (OSError, ValueError, RecursionError, MemoryError) as error:
            skipped.append({"path": entry["shown"], "reason": type(error).__name__})
    print(json.dumps({"python": sys.version.split()[0], "problems": problems, "checked": checked, "skipped": skipped}))


if __name__ == "__main__":
    main()
