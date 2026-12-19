import socket
import threading

# 只对 GitHub 相关域名做 IP 直连，其余按原样解析
ROUTES = {
    'github.com': ('140.82.112.3', 443),
    'api.github.com': ('140.82.112.6', 443),
    'codeload.github.com': ('140.82.112.9', 443),
}
LISTEN = ('127.0.0.1', 8899)


def pipe(src, dst):
    try:
        while True:
            data = src.recv(65536)
            if not data:
                break
            dst.sendall(data)
    except Exception:
        pass
    try:
        dst.shutdown(socket.SHUT_WR)
    except Exception:
        pass


def handle(client):
    try:
        head = b''
        while b'\r\n\r\n' not in head:
            chunk = client.recv(4096)
            if not chunk:
                return
            head += chunk
            if len(head) > 65536:
                return
        line = head.split(b'\r\n', 1)[0].decode('latin-1')
        parts = line.split()
        if len(parts) < 2 or parts[0].upper() != 'CONNECT':
            client.close()
            return
        host = parts[1].rsplit(':', 1)[0]
        target = ROUTES.get(host, (host, 443))
        upstream = socket.create_connection(target, timeout=15)
        client.sendall(b'HTTP/1.1 200 Connection Established\r\n\r\n')
        leftover = head.split(b'\r\n\r\n', 1)[1]
        if leftover:
            upstream.sendall(leftover)
        threading.Thread(target=pipe, args=(client, upstream), daemon=True).start()
        pipe(upstream, client)
    except Exception:
        try:
            client.close()
        except Exception:
            pass


def main():
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(LISTEN)
    srv.listen(64)
    print('proxy listening on %s:%d' % LISTEN, flush=True)
    while True:
        conn, _ = srv.accept()
        threading.Thread(target=handle, args=(conn,), daemon=True).start()


if __name__ == '__main__':
    main()
