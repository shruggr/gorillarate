import { Transaction } from '@bsv/sdk'

interface FeeModel {
  computeFee: (transaction: Transaction) => Promise<number>
}

/**
 * Represents the "Gorilla Rate" transaction fee model.
 * This model calculates fees based on transaction size plus additional fees/credits
 * for UTXO set growth or reduction.
 */
export default class GorillaRate implements FeeModel {
  /**
   * @property
   * Denotes the number of satoshis paid per kilobyte of transaction size.
   */
  baseSatoshisPerKB: number

  /**
   * @property
   * Denotes the number of satoshis paid (or credited) per kilobyte of UTXO set growth (or reduction).
   * Positive when creating new UTXOs, negative when spending UTXOs.
   */
  utxoSatoshisPerKB: number

  /**
   * Constructs an instance of the Gorilla Rate fee model.
   *
   * @param {number} baseSatoshisPerKB - The number of satoshis per kilobyte to charge for transaction size.
   * @param {number} utxoSatoshisPerKB - The number of satoshis per kilobyte to charge for UTXO additions or credit for removals.
   */
  constructor(baseSatoshisPerKB: number, utxoSatoshisPerKB: number) {
    this.baseSatoshisPerKB = baseSatoshisPerKB
    this.utxoSatoshisPerKB = utxoSatoshisPerKB
  }

  /**
   * Computes the fee for a given transaction.
   *
   * @param tx The transaction for which a fee is to be computed.
   * @returns The fee in satoshis for the transaction.
   */
  async computeFee(tx: Transaction): Promise<number> {
    const getVarIntSize = (i: number): number => {
      if (i > 2 ** 32) {
        return 9
      } else if (i > 2 ** 16) {
        return 5
      } else if (i > 253) {
        return 3
      } else {
        return 1
      }
    }

    let size = 4
    size += getVarIntSize(tx.inputs.length)
    for (let i = 0; i < tx.inputs.length; i++) {
      const input = tx.inputs[i]
      size += 40
      let scriptLength: number
      if (typeof input.unlockingScript === 'object') {
        scriptLength = input.unlockingScript.toBinary().length
      } else if (typeof input.unlockingScriptTemplate === 'object') {
        scriptLength = await input.unlockingScriptTemplate.estimateLength(
          tx,
          i
        )
      } else {
        throw new Error(
          'All inputs must have an unlocking script or an unlocking script template for Gorilla Rate fee computation.'
        )
      }
      size += getVarIntSize(scriptLength)
      size += scriptLength
    }
    size += getVarIntSize(tx.outputs.length)
    for (const out of tx.outputs) {
      size += 8
      const length = out.lockingScript.toBinary().length
      size += getVarIntSize(length)
      size += length
    }
    size += 4

    const baseFee = Math.ceil((size / 1000) * this.baseSatoshisPerKB)

    let utxoAddedSize = 0
    for (const output of tx.outputs) {
      if (output.satoshis && output.satoshis > 0) {
        utxoAddedSize += output.lockingScript.toBinary().length
      }
    }

    let utxoRemovedSize = 0
    for (const input of tx.inputs) {
      if (input.sourceTransaction) {
        const sourceOutput = input.sourceTransaction.outputs[input.sourceOutputIndex]
        if (sourceOutput && sourceOutput.lockingScript) {
          utxoRemovedSize += sourceOutput.lockingScript.toBinary().length
        }
      }
    }

    const netUTXOSize = utxoAddedSize - utxoRemovedSize
    let utxoFee = 0
    if (netUTXOSize > 0) {
      utxoFee = Math.ceil((netUTXOSize / 1000) * this.utxoSatoshisPerKB)
    } else if (netUTXOSize < 0) {
      utxoFee = -Math.ceil((-netUTXOSize / 1000) * this.utxoSatoshisPerKB)
    }

    const totalFee = baseFee + utxoFee
    return Math.max(0, totalFee)
  }
}
