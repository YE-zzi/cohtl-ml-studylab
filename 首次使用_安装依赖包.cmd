@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8

set "PY_CMD="
where python >nul 2>nul && set "PY_CMD=python"
if not defined PY_CMD (
    where py >nul 2>nul && set "PY_CMD=py -3"
)
if not defined PY_CMD (
    for %%P in (
        "%USERPROFILE%\anaconda3\python.exe"
        "%USERPROFILE%\miniconda3\python.exe"
        "C:\ProgramData\anaconda3\python.exe"
        "C:\ProgramData\miniconda3\python.exe"
        "C:\Python314\python.exe"
        "C:\Python313\python.exe"
        "C:\Python312\python.exe"
        "C:\Python311\python.exe"
    ) do (
        if not defined PY_CMD if exist %%P set "PY_CMD=%%~P"
    )
)

if not defined PY_CMD (
    echo [提示] 未检测到 Python 3，请先安装 Python 3.10+ 或 Anaconda。
    pause
    exit /b 1
)

echo 正在使用清华镜像源安装本网页所需的机器学习依赖包（若开启了代理/梯子建议先临时关闭）...
%PY_CMD% -m pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple
if errorlevel 1 (
    echo.
    echo [提示] 安装过程中出现报错，可尝试关闭代理后重试，或在 Anaconda Prompt 中运行：
    echo        pip install -r requirements.txt
) else (
    echo.
    echo [完成] 依赖包已安装就绪！现在可以双击【一键启动_共水热液化实训.cmd】打开网页。
)
pause
endlocal
