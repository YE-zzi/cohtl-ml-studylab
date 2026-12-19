"""双击启动入口的本地服务管理（改进版）；不安装包，不改系统设置。"""
from pathlib import Path
import datetime as dt
import importlib.util
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser

ROOT = Path(__file__).resolve().parent

def stamp():
    return dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M:%S %z')[:-2] + ':00'

def main():
    packages = ['streamlit', 'numpy', 'pandas', 'sklearn', 'scipy', 'xgboost', 'shap', 'altair', 'openpyxl']
    missing = [p for p in packages if importlib.util.find_spec(p) is None]
    if missing:
        print('启动未完成：当前 Python 环境缺少以下依赖包：' + ', '.join(missing))
        print('请先双击本文件夹中的【首次使用_安装依赖包.cmd】，或手动执行：')
        print('    pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple')
        return 1
    if '--check' in sys.argv:
        print('环境核对通过：' + sys.version.split()[0] + '；所需包均存在。')
        return 0
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    logs = ROOT / '运行日志'
    logs.mkdir(exist_ok=True)
    log = logs / (dt.datetime.now().strftime('%Y%m%d_%H%M%S') + '_server.log')
    url = f'http://127.0.0.1:{port}'
    env = os.environ.copy()
    env['COHTL_LOCAL_DESKTOP'] = '1'
    env['PYTHONUTF8'] = '1'
    env['PYTHONIOENCODING'] = 'utf-8'
    command = [
        sys.executable, '-m', 'streamlit', 'run', str(ROOT / 'app.py'),
        '--server.address=127.0.0.1', '--server.port=' + str(port),
        '--server.headless=true', '--browser.gatherUsageStats=false',
        '--server.fileWatcherType=none',
    ]
    state = {'started': stamp(), 'url': url, 'launcher_pid': os.getpid(), 'log': str(log), 'status': 'starting'}
    status_path = logs / '当前服务.json'
    try:
        with log.open('a', encoding='utf-8') as handle:
            proc = subprocess.Popen(command, cwd=ROOT, env=env, stdout=handle, stderr=subprocess.STDOUT)
            state['server_pid'] = proc.pid
            status_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding='utf-8')
            print(f'正在启动共水热液化实训（改进版），服务任务号（PID）：{proc.pid}')
            print('日志：' + str(log))
            print('停止：在本窗口按 Ctrl+C；关闭网页不会丢失已自动保存的作业。')
            for _ in range(80):
                if proc.poll() is not None:
                    raise RuntimeError('服务提前退出，请查看日志。')
                try:
                    with urllib.request.urlopen(url + '/_stcore/health', timeout=1) as response:
                        if response.status == 200:
                            break
                except OSError:
                    time.sleep(.25)
            else:
                raise RuntimeError('20秒内服务尚未就绪，请查看日志。')
            state['status'] = 'ready'
            status_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding='utf-8')
            print('已就绪：' + url)
            if '--no-browser' not in sys.argv:
                webbrowser.open(url)
            proc.wait()
    except KeyboardInterrupt:
        if 'proc' in locals() and proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)
        print('本地服务已停止，作业已保留。')
    except Exception as ex:
        print('启动未完成：' + str(ex))
        if 'proc' in locals() and proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)
        state['error'] = str(ex)
        return 1
    finally:
        state['status'] = 'stopped'
        state['stopped'] = stamp()
        status_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding='utf-8')
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
