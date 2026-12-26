'use client';
import { LABEL } from './api';

export const Tag = ({ status }) => <span className={`tag ${status}`}>{LABEL[status]}</span>;
export const Alert = ({ text }) => (text ? <p className="alert" role="alert">{text}</p> : null);
