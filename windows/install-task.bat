@echo off
rem model-router Windows 安装（计划任务，开机自启）
rem 先手动把 %USERPROFILE%\.local\share\model-router\router.js 和 config.json 放好

set "NODE_EXE=node"
where node >nul 2>nul || (
    echo 未找到 node，请先安装 Node.js 18+
    pause & exit /b 1
)

schtasks /Create /F /TN "model-router" /SC ONLOGON ^
    /TR "\"%NODE_EXE%\" \"%USERPROFILE%\.local\share\model-router\router.js\"" ^
    >nul && echo 已创建开机自启任务 model-router

set MODEL_ROUTER_CONFIG=%USERPROFILE%\.config\model-router\config.json
start "" "%NODE_EXE%" "%USERPROFILE%\.local\share\model-router\router.js"
echo 路由已启动，监听 %MODEL_ROUTER_CONFIG% 里配置的地址
pause