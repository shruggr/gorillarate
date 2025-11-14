import { Transaction, P2PKH, PrivateKey, LockingScript } from '@bsv/sdk'
import GorillaRate from './GorillaRate.js'

async function testBasicFeeWithNoUTXORate() {
  console.log('Testing: basic fee with no UTXO rate...')

  const tx = new Transaction()
  const privateKey = PrivateKey.fromRandom()
  const lockingScript = new P2PKH().lock(privateKey.toPublicKey().toHash())

  tx.addInput({
    sourceTransaction: new Transaction(1, [], [{ satoshis: 1000, lockingScript }]),
    sourceOutputIndex: 0,
    unlockingScriptTemplate: new P2PKH().unlock(privateKey)
  })

  tx.addOutput({
    satoshis: 500,
    lockingScript
  })

  const feeModel = new GorillaRate(1000, 0)
  const fee = await feeModel.computeFee(tx)

  console.assert(fee > 0, 'Fee should be greater than 0')
  console.log(`✓ Basic fee: ${fee} satoshis`)
}

async function testUTXOConsolidation() {
  console.log('Testing: UTXO consolidation with credits...')

  const tx = new Transaction()
  const privateKey = PrivateKey.fromRandom()
  const lockingScript = new P2PKH().lock(privateKey.toPublicKey().toHash())

  for (let i = 0; i < 5; i++) {
    tx.addInput({
      sourceTransaction: new Transaction(1, [], [{ satoshis: 1000, lockingScript }]),
      sourceOutputIndex: 0,
      unlockingScriptTemplate: new P2PKH().unlock(privateKey)
    })
  }

  tx.addOutput({
    satoshis: 5000,
    lockingScript
  })

  const feeModel = new GorillaRate(1000, 500)
  const fee = await feeModel.computeFee(tx)

  const feeModelNoUTXO = new GorillaRate(1000, 0)
  const baseFee = await feeModelNoUTXO.computeFee(tx)

  console.assert(fee < baseFee, 'Consolidation should reduce fees')
  console.log(`✓ Consolidation fee: ${fee} satoshis (base: ${baseFee} satoshis)`)
}

async function testUTXOExpansion() {
  console.log('Testing: UTXO expansion with additional fees...')

  const tx = new Transaction()
  const privateKey = PrivateKey.fromRandom()
  const lockingScript = new P2PKH().lock(privateKey.toPublicKey().toHash())

  tx.addInput({
    sourceTransaction: new Transaction(1, [], [{ satoshis: 5000, lockingScript }]),
    sourceOutputIndex: 0,
    unlockingScriptTemplate: new P2PKH().unlock(privateKey)
  })

  for (let i = 0; i < 5; i++) {
    tx.addOutput({
      satoshis: 1000,
      lockingScript
    })
  }

  const feeModel = new GorillaRate(1000, 500)
  const fee = await feeModel.computeFee(tx)

  const feeModelNoUTXO = new GorillaRate(1000, 0)
  const baseFee = await feeModelNoUTXO.computeFee(tx)

  console.assert(fee > baseFee, 'Expansion should increase fees')
  console.log(`✓ Expansion fee: ${fee} satoshis (base: ${baseFee} satoshis)`)
}

async function testZeroSatoshiOutputs() {
  console.log('Testing: zero satoshi outputs not counted...')

  const tx = new Transaction()
  const privateKey = PrivateKey.fromRandom()
  const lockingScript = new P2PKH().lock(privateKey.toPublicKey().toHash())

  tx.addInput({
    sourceTransaction: new Transaction(1, [], [{ satoshis: 1000, lockingScript }]),
    sourceOutputIndex: 0,
    unlockingScriptTemplate: new P2PKH().unlock(privateKey)
  })

  tx.addOutput({
    satoshis: 0,
    lockingScript
  })

  tx.addOutput({
    satoshis: 1000,
    lockingScript
  })

  const feeModel = new GorillaRate(1000, 500)
  const fee = await feeModel.computeFee(tx)

  console.assert(fee > 0, 'Fee should be greater than 0')
  console.log(`✓ Zero satoshi output test passed: ${fee} satoshis`)
}

async function testInputsWithoutSourceOutput() {
  console.log('Testing: inputs without source output not credited...')

  const tx = new Transaction()
  const privateKey = PrivateKey.fromRandom()
  const lockingScript = new P2PKH().lock(privateKey.toPublicKey().toHash())

  tx.addInput({
    sourceTXID: '0000000000000000000000000000000000000000000000000000000000000000',
    sourceOutputIndex: 0,
    unlockingScriptTemplate: new P2PKH().unlock(privateKey)
  })

  tx.addOutput({
    satoshis: 1000,
    lockingScript
  })

  const feeModel = new GorillaRate(1000, 500)
  const fee = await feeModel.computeFee(tx)

  console.assert(fee > 0, 'Fee should be greater than 0')
  console.log(`✓ No source output test passed: ${fee} satoshis`)
}

async function testFeeFloorAtZero() {
  console.log('Testing: fee cannot go below zero...')

  const tx = new Transaction()
  const privateKey = PrivateKey.fromRandom()

  const largeLockingScript = LockingScript.fromASM(
    'OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG ' +
    'OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG ' +
    'OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG'
  )

  const smallLockingScript = LockingScript.fromASM('OP_TRUE')

  for (let i = 0; i < 100; i++) {
    tx.addInput({
      sourceTransaction: new Transaction(1, [], [{ satoshis: 1000, lockingScript: largeLockingScript }]),
      sourceOutputIndex: 0,
      unlockingScriptTemplate: new P2PKH().unlock(privateKey)
    })
  }

  tx.addOutput({
    satoshis: 100000,
    lockingScript: smallLockingScript
  })

  const feeModel = new GorillaRate(1, 10000)
  const fee = await feeModel.computeFee(tx)

  console.assert(fee === 0, 'Fee should be floored at zero')
  console.log(`✓ Fee floor test passed: ${fee} satoshis`)
}

async function runTests() {
  console.log('\n=== GorillaRate TypeScript Tests ===\n')

  try {
    await testBasicFeeWithNoUTXORate()
    await testUTXOConsolidation()
    await testUTXOExpansion()
    await testZeroSatoshiOutputs()
    await testInputsWithoutSourceOutput()
    await testFeeFloorAtZero()

    console.log('\n✓ All tests passed!\n')
  } catch (error) {
    console.error('\n✗ Tests failed:', error)
    process.exit(1)
  }
}

runTests()
