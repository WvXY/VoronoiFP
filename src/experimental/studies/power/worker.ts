import { balance, type Request } from './balance.ts'

self.onmessage = ({ data }: MessageEvent<Request>) => self.postMessage(balance(data))
