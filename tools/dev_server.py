"""本地试玩用的静态服务器：和 python3 -m http.server 一样，但告诉浏览器不要缓存，
改了脚本或模型后刷新就能看到最新效果。

用法：python3 tools/dev_server.py [端口，默认 8091] [目录，默认 game-3d]
"""
import sys, os, functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8091
root = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "game-3d")


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


ThreadingHTTPServer(("127.0.0.1", port), functools.partial(NoCache, directory=os.path.abspath(root))).serve_forever()
