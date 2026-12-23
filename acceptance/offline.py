"""Fail closed. Run a single child under inherited Linux syscall restrictions."""
import ctypes as c
import errno
import os
import sys

try:
    lib = c.CDLL("libseccomp.so.2")
    lib.seccomp_init.restype = c.c_void_p
    ctx = c.c_void_p(lib.seccomp_init(0x7fff0000))  # SCMP_ACT_ALLOW
    if not ctx:
        raise RuntimeError("seccomp_init")
    for call in ("socket", "connect", "sendto", "sendmsg", "sendmmsg", "io_uring_setup"):
        nr = lib.seccomp_syscall_resolve_name(call.encode())
        if nr < 0 or lib.seccomp_rule_add(ctx, 0x50000 | errno.EPERM, nr, 0):
            raise RuntimeError(call)
    if lib.seccomp_load(ctx):
        raise RuntimeError("seccomp_load")
except Exception as exc:
    sys.exit("isolation unavailable: " + str(exc))
os.execvp(sys.argv[1], sys.argv[1:])
