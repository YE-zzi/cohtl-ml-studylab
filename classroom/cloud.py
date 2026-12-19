"""Streamlit component entry point. Only the static directory is web-accessible."""
import json
from pathlib import Path

import streamlit as st
from streamlit.components.v1 import declare_component

from .service import Classroom

_frontend = declare_component("zhixing", path=str(Path(__file__).parent / "static"))
_KEY = "zhixing_request"


def handle():
    request = st.session_state.get(_KEY)
    if not isinstance(request, dict):
        return
    ident = request.get("id")
    if not isinstance(ident, str) or len(ident) > 64:
        return
    if st.session_state.get("zhixing_reply", {}).get("id") == ident:
        return
    reply = {"id": ident}
    try:
        result = st.session_state.zhixing_lab.dispatch(request.get("action"), request.get("body"))
        json.dumps(result, allow_nan=False)
        reply["result"] = result
    except ValueError as exc:
        reply.update(error=str(exc)[:450], validation=True)
    except Exception:
        reply.update(error="本次计算未完成。请检查输入、表格与模型设置后再试。")
    st.session_state.zhixing_reply = reply


def show():
    if "zhixing_lab" not in st.session_state:
        st.session_state.zhixing_lab = Classroom()
    _frontend(key=_KEY, default=None, reply=st.session_state.get("zhixing_reply"), on_change=handle)
