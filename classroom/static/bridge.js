'use strict';
// A single in-flight request keeps Streamlit from coalescing two widget changes.
const api = (() => {
  let current = null, tail = Promise.resolve();
  const send = (type, rest) => window.parent.postMessage(
    {isStreamlitMessage: true, type: 'streamlit:' + type, ...rest}, location.origin);
  window.addEventListener('message', event => {
    if (event.source !== window.parent || event.origin !== location.origin ||
        event.data?.type !== 'streamlit:render') return;
    const reply = event.data.args?.reply;
    if (!current || reply?.id !== current.id) return;
    const request = current;
    current = null;
    clearTimeout(request.timer);
    if (reply.error) {
      const error = new Error(reply.error);
      error.validation = !!reply.validation;
      request.reject(error);
    } else {
      request.resolve(reply.result);
    }
  });
  send('componentReady', {apiVersion: 1});
  send('setFrameHeight', {height: 820});
  async function submit(action, data, binary) {
    let body = data;
    if (data instanceof FormData) {
      body = {};
      for (const [name, value] of data) {
        if (typeof value === 'string') { body[name] = value; continue; }
        if (value.size > 5 * 1024 * 1024) throw new Error('表格不能超过 5 MiB。');
        const encoded = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',')[1]);
          reader.onerror = () => reject(new Error('无法读取所选文件。'));
          reader.readAsDataURL(value);
        });
        body[name] = {name: value.name, data: encoded};
      }
    }
    const id = crypto.randomUUID();
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        current = null;
        reject(new Error('请求超时。请检查网络或刷新页面，重新加载开发数据后再试。'));
      }, 120000);
      current = {id, timer, resolve, reject};
      send('setComponentValue', {dataType: 'json', value: {id, action, body}});
    });
    if (!binary) return result;
    const bytes = Uint8Array.from(atob(result), x => x.charCodeAt(0));
    return new Blob([bytes], {type: 'application/zip'});
  }
  return (action, data = {}, binary = false) => {
    const request = tail.then(() => submit(action, data, binary));
    tail = request.catch(() => {});
    return request;
  };
})();
