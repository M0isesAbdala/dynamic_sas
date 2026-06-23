import http from 'http';

const SERVER = http.createServer((request, response) => {
    response.writeHead(200);
    response.end('test', 'utf-8');
});

SERVER.listen(3000, () => {
    console.log('server on');
})