const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');

const packageDefinition = protoLoader.loadSync('src/proto/helloka.proto', {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const hellokaProto = grpc.loadPackageDefinition(packageDefinition).helloka;

const client = new hellokaProto.HellokaService(
  'localhost:50052',
  grpc.credentials.createInsecure(),
);

// Test basic method first
client.GetHelloka({}, (error, response) => {
  if (error) {
    console.error('GetHelloka error:', error);
  } else {
    console.log('GetHelloka response:', response);
  }
});

// Test streaming method
const stream = client.StreamVideo({ video_name: '01.mov' });

stream.on('data', (chunk) => {
  console.log(`Received chunk ${chunk.chunk_index}/${chunk.total_chunks}`);
});

stream.on('end', () => {
  console.log('Stream ended');
});

stream.on('error', (error) => {
  console.error('Stream error:', error);
});
