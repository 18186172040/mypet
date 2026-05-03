/**
 * 宠物大富翁 - Jest 测试运行器
 * 
 * 运行方式:
 *   npm test              - 运行所有测试
 *   npm run test:watch    - 监视模式
 *   npm run test:coverage - 生成覆盖率报告
 */

const path = require('path');

// 测试配置
const testConfig = {
    testEnvironment: 'node',
    testMatch: ['**/tests/**/*.test.js'],
    collectCoverageFrom: [
        'services/**/*.js',
        'config/**/*.js',
        'routes/**/*.js',
        '!**/node_modules/**'
    ],
    coverageDirectory: 'coverage',
    verbose: true,
    testTimeout: 10000
};

module.exports = testConfig;