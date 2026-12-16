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
    echo [提示] 未在当前电脑检测到 Python 3。
    echo 请先安装 Python 3.10+ 或 Anaconda（安装时勾选 Add to PATH），然后重新双击本文件。
    pause
    exit /b 1
)

echo 使用的 Python 解释器：%PY_CMD%
%PY_CMD% launcher.py
if errorlevel 1 pause
endlocal
