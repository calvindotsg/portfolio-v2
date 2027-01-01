"""serve.py <port> <folder>: the folder over http on 127.0.0.1, for the gate's browser rows.

`python -m http.server` lets 5 connections wait to be accepted (128 from Python 3.15; a Mac's own is 3.9). Six browsers
loading pages at once pass that, and macOS resets the rest, so a stylesheet fails to load and a good page fails its row.
128 is the most macOS allows by default.
"""
import functools
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Server(ThreadingHTTPServer):
    request_queue_size = 128


port, folder = sys.argv[1:]
Server(("127.0.0.1", int(port)), functools.partial(SimpleHTTPRequestHandler, directory=folder)).serve_forever()
