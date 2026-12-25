@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem 数据目录固定为本目录下的 data（可用 set 覆盖，注意用引号避免行尾空格）
set "WALLPAPER_DATA_DIR=%~dp0data"
if "%WALLPAPER_DATA_DIR:~-1%"=="\" set "WALLPAPER_DATA_DIR=%WALLPAPER_DATA_DIR:~0,-1%"

echo 数据目录：%WALLPAPER_DATA_DIR%

if not exist "node_modules\next" (
  echo [1/3] 首次运行，安装依赖（约 5-10 分钟，网络盘会更慢）...
  call npm ci || goto :fail
) else (
  echo [1/3] 依赖已就绪
)

if not exist ".next\BUILD_ID" (
  echo [2/3] 构建生产包...
  call npm run build || goto :fail
) else (
  echo [2/3] 构建产物已存在
)

echo [3/3] 启动服务 http://localhost:3000  （后台 /admin）
call npm run start
exit /b 0

:fail
echo.
echo 启动失败，请把上面的报错发给我。
pause
exit /b 1
